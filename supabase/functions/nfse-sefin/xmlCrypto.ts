// Utilitários criptográficos NATIVOS (Web Crypto API / Rust) para Sefin Nacional
// Zero dependências pesadas (sem node-forge): assinatura XMLDSig RSA-SHA256 em < 10ms de CPU

export interface ParsedPemBundle {
  certPem: string;
  certChainPem: string;
  keyPem: string;
  certBase64Clean: string;
  pkcs8DerBytes: Uint8Array;
}

function pemToDerBytes(pem: string): Uint8Array {
  const b64 = pem
    .replace(/-----BEGIN [A-Z0-9 ]+-----/g, '')
    .replace(/-----END [A-Z0-9 ]+-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function parsePemBundleJson(jsonBytes: Uint8Array): ParsedPemBundle {
  const text = new TextDecoder().decode(jsonBytes);
  const parsed = JSON.parse(text);
  if (!parsed?.certPem || !parsed?.pkcs8KeyPem) {
    throw new Error(
      'Certificado em formato antigo. Acesse Perfil > Organização e clique em "Atualizar A1" para reprocessar o .pfx.'
    );
  }

  const certPem = String(parsed.certPem);
  const certChainPem = String(parsed.certChainPem || parsed.certPem);
  const keyPem = String(parsed.pkcs8KeyPem);
  const certBase64Clean = certPem
    .replace(/-----BEGIN CERTIFICATE-----/g, '')
    .replace(/-----END CERTIFICATE-----/g, '')
    .replace(/\s+/g, '');
  const pkcs8DerBytes = pemToDerBytes(keyPem);

  return { certPem, certChainPem, keyPem, certBase64Clean, pkcs8DerBytes };
}

async function sha256Base64Native(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return bytesToBase64(new Uint8Array(hashBuffer));
}

async function rsaSha256SignBase64Native(text: string, pkcs8DerBytes: Uint8Array): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    pkcs8DerBytes,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const data = new TextEncoder().encode(text);
  const sigBuffer = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cryptoKey, data);
  return bytesToBase64(new Uint8Array(sigBuffer));
}

/**
 * Assina o elemento alvo (infDPS ou infPedReg) usando XMLDSig RSA-SHA256 Enveloped via Web Crypto nativo.
 */
export async function signNfseXml(params: {
  xml: string;
  targetTag: 'infDPS' | 'infPedReg';
  rootCloseTag: '</DPS>' | '</pedRegEvento>';
  referenceId: string;
  pem: ParsedPemBundle;
}): Promise<string> {
  const { xml, targetTag, rootCloseTag, referenceId, pem } = params;

  const openPattern = new RegExp(`<${targetTag}\\s+Id="${referenceId}">[\\s\\S]*?<\\/${targetTag}>`);
  const match = xml.match(openPattern);
  if (!match) {
    throw new Error(`Elemento <${targetTag} Id="${referenceId}"> não localizado para assinatura XMLDSig.`);
  }

  const canonicalTarget = match[0].replace(
    `<${targetTag} Id="${referenceId}">`,
    `<${targetTag} xmlns="http://www.sped.fazenda.gov.br/nfse" Id="${referenceId}">`
  );

  const digestValue = await sha256Base64Native(canonicalTarget);

  const signedInfo =
    `<SignedInfo xmlns="http://www.w3.org/2000/09/xmldsig#">` +
    `<CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"></CanonicalizationMethod>` +
    `<SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"></SignatureMethod>` +
    `<Reference URI="#${referenceId}">` +
    `<Transforms>` +
    `<Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"></Transform>` +
    `<Transform Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"></Transform>` +
    `</Transforms>` +
    `<DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"></DigestMethod>` +
    `<DigestValue>${digestValue}</DigestValue>` +
    `</Reference>` +
    `</SignedInfo>`;

  const signatureValue = await rsaSha256SignBase64Native(signedInfo, pem.pkcs8DerBytes);

  const signatureXml =
    `<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">` +
    signedInfo.replace(' xmlns="http://www.w3.org/2000/09/xmldsig#"', '') +
    `<SignatureValue>${signatureValue}</SignatureValue>` +
    `<KeyInfo><X509Data><X509Certificate>${pem.certBase64Clean}</X509Certificate></X509Data></KeyInfo>` +
    `</Signature>`;

  return xml.replace(rootCloseTag, `${signatureXml}${rootCloseTag}`);
}

export async function gzipStringToBase64(content: string): Promise<string> {
  const inputBytes = new TextEncoder().encode(content);
  const stream = new Blob([inputBytes]).stream().pipeThrough(new CompressionStream('gzip'));
  const compressedBuf = await new Response(stream).arrayBuffer();
  return bytesToBase64(new Uint8Array(compressedBuf));
}

export async function gunzipBase64ToString(b64: string): Promise<string> {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).text();
}
