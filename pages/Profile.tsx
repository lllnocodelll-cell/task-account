import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Input';
import { Tooltip } from '../components/ui/Tooltip';
import { User, Mail, Phone, MapPin, Camera, Shield, Key, Save, LogOut, Loader2, Briefcase, ScanFace, Building2, Upload, FileText, ExternalLink, HardDrive, ChevronDown, Eye, EyeOff, Check, X, Lock, ArrowLeft } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import { OfficeNfseCertificateCard } from '../components/nfse/OfficeNfseCertificateCard';
import { Modal } from '../components/ui/Modal';
import { UserRole, TAX_REGIME_LABELS } from '../types';
import { supabase } from '../utils/supabaseClient';
import { compressFileIfNeeded } from '../utils/fileCompression';
import { PasswordStrengthMeter } from '../components/ui/PasswordStrengthMeter';
import { formatCnpjCpf } from '../utils/stringUtils';
import { PushNotificationBanner } from '../components/pwa/PushNotificationBanner';
import { 
   PLANS_LIST, 
   getPlanConfig, 
   bytesToGb, 
   formatStorageUsed,
   calculateStoragePercentage, 
   getStorageUsageStatus, 
   DEFAULT_PLAN,
   PlanName
} from '../constants/plans';

interface ProfileProps {
   userProfile: any;
   onProfileUpdate?: () => void;
   onBack?: () => void;
}

interface UserProfile {
   id: string;
   full_name: string | null;
   role: string; // 'gestor' | 'operacional' | 'cliente'
   job_title: string | null; // e.g. 'CEO', 'Contador'
   email: string | null;
   phone: string | null;
   location: string | null;
   avatar_url: string | null;
   org_name: string | null;
   org_id?: string;
   client_ids?: string[];
}

export const Profile: React.FC<ProfileProps> = ({ userProfile, onProfileUpdate, onBack }) => {
   const [activeTab, setActiveTab] = useState('personal');
   const [loading, setLoading] = useState(true);
   const [updating, setUpdating] = useState(false);
   const [uploadingAvatar, setUploadingAvatar] = useState(false);
   const [profile, setProfile] = useState<UserProfile | null>(null);

   const [companies, setCompanies] = useState<any[]>([]);
   const [loadingCompanies, setLoadingCompanies] = useState(false);

   // File input ref
   const fileInputRef = useRef<HTMLInputElement>(null);

   // Personal Form States
   const [fullName, setFullName] = useState('');
   const [phone, setPhone] = useState('');
   const [location, setLocation] = useState('');
   const [orgName, setOrgName] = useState('');
   const [jobTitle, setJobTitle] = useState('');
   const [role, setRole] = useState<string>('gestor');

   // Security Form States
   const [currentPassword, setCurrentPassword] = useState('');
   const [newPassword, setNewPassword] = useState('');
   const [confirmNewPassword, setConfirmNewPassword] = useState('');
   const [updatingPassword, setUpdatingPassword] = useState(false);
   const [showCurrentPassword, setShowCurrentPassword] = useState(false);
   const [showNewPassword, setShowNewPassword] = useState(false);
   const [showConfirmPassword, setShowConfirmPassword] = useState(false);


   const { addToast } = useToast();

   // Modal Change Plan State
   const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
   const [selectedNewPlan, setSelectedNewPlan] = useState('');
   const [activeClientsCount, setActiveClientsCount] = useState(0);
   const [planChangeError, setPlanChangeError] = useState<string | null>(null);

   // Office Form States
   const [isSection1Expanded, setIsSection1Expanded] = useState(true);
   const [isSection2Expanded, setIsSection2Expanded] = useState(true);
   const [officeExists, setOfficeExists] = useState(false);
   const [officeCompanyName, setOfficeCompanyName] = useState('');
   const [officeDocument, setOfficeDocument] = useState('');
   const [officeConstitutionDate, setOfficeConstitutionDate] = useState('');
   const [officeZipCode, setOfficeZipCode] = useState('');
   const [officeStreet, setOfficeStreet] = useState('');
   const [officeStreetNumber, setOfficeStreetNumber] = useState('');
   const [officeComplement, setOfficeComplement] = useState('');
   const [officeNeighborhood, setOfficeNeighborhood] = useState('');
   const [officeCity, setOfficeCity] = useState('');
   const [officeState, setOfficeState] = useState('');
   const [officePlanName, setOfficePlanName] = useState<string>(DEFAULT_PLAN.name);
   const [officePlanValue, setOfficePlanValue] = useState(DEFAULT_PLAN.price);
   const [officeStorageLimitGb, setOfficeStorageLimitGb] = useState(DEFAULT_PLAN.storageLimitGb);
   const [officeStorageUsedBytes, setOfficeStorageUsedBytes] = useState(0);
   const [officeContractUrl, setOfficeContractUrl] = useState('');
   const [loadingOffice, setLoadingOffice] = useState(false);
   const [savingOffice, setSavingOffice] = useState(false);
   const [uploadingContract, setUploadingContract] = useState(false);

   const contractInputRef = useRef<HTMLInputElement>(null);

   useEffect(() => {
      fetchProfile();
   }, []);

   const fetchCompanies = async (clientIds: string[]) => {
      if (!clientIds || clientIds.length === 0) return;
      try {
         setLoadingCompanies(true);
         const { data, error } = await supabase
            .from('clients')
            .select('id, company_name, trade_name, document, city, state, establishment_type, client_tax_regime_history(*), status')
            .in('id', clientIds);

         if (error) throw error;

         const mappedCompanies = (data || []).map(c => {
            const history = c.client_tax_regime_history || [];
            const currentRegime = history.find((h: any) => !h.end_date);
            return {
               ...c,
               tax_regime: currentRegime?.regime || null
            };
         });

         setCompanies(mappedCompanies);
      } catch (error) {
         console.error('Error fetching companies:', error);
      } finally {
         setLoadingCompanies(false);
      }
   };

   const fetchOfficeDetails = async (orgId: string) => {
      try {
         setLoadingOffice(true);
         const { data, error } = await (supabase as any)
            .from('office_details')
            .select('*')
            .eq('org_id', orgId)
            .maybeSingle();

         if (error) throw error;

         if (data) {
            const planConfig = getPlanConfig(data.plan_name);
            setOfficeExists(true);
            setOfficeCompanyName(data.company_name || '');
            setOfficeDocument(formatCnpjCpf(data.document || ''));
            setOfficeConstitutionDate(data.constitution_date || '');
            setOfficeZipCode(data.zip_code || '');
            setOfficeStreet(data.street || '');
            setOfficeStreetNumber(data.street_number || '');
            setOfficeComplement(data.complement || '');
            setOfficeNeighborhood(data.neighborhood || '');
            setOfficeCity(data.city || '');
            setOfficeState(data.state || '');
            setOfficePlanName(data.plan_name || DEFAULT_PLAN.name);
            setOfficePlanValue(Number(data.plan_value !== undefined && data.plan_value !== null ? data.plan_value : planConfig.price));
            setOfficeStorageLimitGb(Number(data.storage_limit_gb || planConfig.storageLimitGb));
            setOfficeStorageUsedBytes(Number(data.storage_used_bytes || 0));
            setOfficeContractUrl(data.contract_url || '');
         } else {
            setOfficeExists(false);
            setOfficePlanName(DEFAULT_PLAN.name);
            setOfficePlanValue(DEFAULT_PLAN.price);
            setOfficeStorageLimitGb(DEFAULT_PLAN.storageLimitGb);
            setOfficeStorageUsedBytes(0);
         }
      } catch (err) {
         console.error('Error fetching office details:', err);
      } finally {
         setLoadingOffice(false);
      }
   };

   const fetchActiveClientsCount = async (orgId: string) => {
      try {
         const { count, error } = await supabase
            .from('clients')
            .select('*', { count: 'exact', head: true })
            .eq('org_id', orgId)
            .eq('status', 'Ativo');

         if (!error && count !== null) {
            setActiveClientsCount(count);
         }
      } catch (err) {
         console.error('Error counting active clients:', err);
      }
   };

   const validatePlanChange = (targetPlan: string) => {
      setSelectedNewPlan(targetPlan);
      setPlanChangeError(null);

      if (targetPlan === officePlanName) {
         return;
      }

      const targetConfig = getPlanConfig(targetPlan);
      const clientLimit = targetConfig.clientLimit;
      const storageLimitGb = targetConfig.storageLimitGb;

      // Regra 1: Clientes ativos excedem limite do destino (Downgrade)
      if (activeClientsCount > clientLimit) {
         setPlanChangeError(`Seu escritório possui ${activeClientsCount} clientes ativos, mas o plano ${targetPlan} suporta no máximo ${clientLimit} clientes. Para prosseguir, inative clientes adicionais no CRM.`);
         return;
      }

      // Regra 2: Storage utilizado excede limite do destino (Downgrade)
      const storageUsedGb = bytesToGb(officeStorageUsedBytes);
      if (storageUsedGb > storageLimitGb) {
         setPlanChangeError(`Seu escritório utiliza ${storageUsedGb.toFixed(2)} GB, mas o plano ${targetPlan} suporta no máximo ${storageLimitGb} GB. Para prosseguir, remova anexos ou arquivos.`);
         return;
      }
   };

   const handleConfirmPlanChange = async () => {
      if (planChangeError) {
         addToast('error', 'Alteração Bloqueada', 'Limites excedidos para o plano selecionado.');
         return;
      }

      const targetConfig = getPlanConfig(selectedNewPlan);
      const limitGb = targetConfig.storageLimitGb;
      const val = targetConfig.price;

      try {
         if (officeExists) {
            const { error } = await (supabase as any)
               .from('office_details')
               .update({
                  plan_name: selectedNewPlan,
                  plan_value: val,
                  storage_limit_gb: limitGb,
                  updated_at: new Date().toISOString()
               })
               .eq('org_id', profile?.org_id);

            if (error) throw error;
         } else {
            const { error } = await (supabase as any)
               .from('office_details')
               .insert({
                  org_id: profile?.org_id,
                  company_name: officeCompanyName || 'Meu Escritório de Contabilidade',
                  plan_name: selectedNewPlan,
                  plan_value: val,
                  storage_limit_gb: limitGb
               });

            if (error) throw error;
            setOfficeExists(true);
            setOfficeCompanyName('Meu Escritório de Contabilidade');
         }

         setOfficePlanName(selectedNewPlan);
         setOfficePlanValue(val);
         setOfficeStorageLimitGb(limitGb);
         setIsPlanModalOpen(false);
         addToast('success', 'Plano Atualizado', `Plano alterado para ${selectedNewPlan} com sucesso!`);
      } catch (err: any) {
         console.error('Error changing plan:', err);
         addToast('error', 'Erro', 'Erro ao alterar plano: ' + err.message);
      }
   };

   const handleSaveOffice = async () => {
      if (!profile?.org_id) {
         addToast('error', 'Erro', 'Erro: Organização do perfil não identificada.');
         return;
      }
      if (!officeCompanyName.trim()) {
         addToast('warning', 'Razão Social Requerida', 'A Razão Social do escritório é obrigatória.');
         return;
      }
      setSavingOffice(true);

      const planConfig = getPlanConfig(officePlanName);
      const limitGb = officeStorageLimitGb || planConfig.storageLimitGb;
      const val = officePlanValue !== undefined ? officePlanValue : planConfig.price;

      const payload = {
         org_id: profile.org_id,
         company_name: officeCompanyName,
         document: officeDocument,
         constitution_date: officeConstitutionDate || null,
         zip_code: officeZipCode,
         street: officeStreet,
         street_number: officeStreetNumber,
         complement: officeComplement,
         neighborhood: officeNeighborhood,
         city: officeCity,
         state: officeState,
         plan_name: officePlanName,
         plan_value: val,
         storage_limit_gb: limitGb,
         contract_url: officeContractUrl,
         updated_at: new Date().toISOString()
      };

      try {
         const { error } = await (supabase as any)
            .from('office_details')
            .upsert(payload, { onConflict: 'org_id' });

         if (error) throw error;
         
         addToast('success', 'Salvo com Sucesso', 'Dados do escritório salvos com sucesso!');
         setOfficeExists(true);
         setOfficePlanValue(val);
         setOfficeStorageLimitGb(limitGb);
      } catch (err: any) {
         console.error('Error saving office details:', err);
         addToast('error', 'Erro ao Salvar', err.message || 'Erro ao salvar dados do escritório.');
      } finally {
         setSavingOffice(false);
      }
   };

   const handleCepChange = async (cep: string) => {
      const cleanCep = cep.replace(/\D/g, '');
      setOfficeZipCode(cleanCep.slice(0, 8));
      
      if (cleanCep.length === 8) {
         try {
            const res = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`);
            const data = await res.json();
            if (!data.erro) {
               setOfficeStreet(data.logradouro || '');
               setOfficeNeighborhood(data.bairro || '');
               setOfficeCity(data.localidade || '');
               setOfficeState(data.uf || '');
            }
         } catch (err) {
            console.error('Error fetching address by CEP:', err);
         }
      }
   };

   const handleContractUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (file.type !== 'application/pdf') {
         addToast('warning', 'Formato Inválido', 'Apenas arquivos PDF são permitidos.');
         return;
      }

      try {
         setUploadingContract(true);
         const fileExt = 'pdf';
         const fileName = `${profile?.org_id || 'office'}_contract_${Date.now()}.${fileExt}`;
         const filePath = `office_contracts/${fileName}`;

         const { error: uploadError } = await supabase.storage
            .from('documents')
            .upload(filePath, file, { upsert: true });

         if (uploadError) throw uploadError;

         const { data: { publicUrl } } = supabase.storage
            .from('documents')
            .getPublicUrl(filePath);

         setOfficeContractUrl(publicUrl);
         addToast('success', 'PDF Anexado', 'Contrato PDF enviado com sucesso!');
      } catch (err: any) {
         console.error('Erro no upload de contrato:', err);
         addToast('error', 'Erro de Envio', 'Erro ao fazer upload do contrato: ' + err.message);
      } finally {
         setUploadingContract(false);
      }
   };

   const fetchProfile = async () => {
      try {
         const { data: { user } } = await supabase.auth.getUser();

         if (!user) return;

         const { data, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', user.id)
            .single();

         if (error) throw error;

         if (data) {
            let finalProfile: UserProfile = {
               ...data,
               email: user.email || '',
               client_ids: []
            };

            const { data: memberInfo } = await supabase
               .from('members')
               .select('client_ids')
               .eq('email', user.email || '')
               .maybeSingle();

            if (memberInfo && memberInfo.client_ids && memberInfo.client_ids.length > 0) {
               finalProfile.client_ids = memberInfo.client_ids;
               fetchCompanies(memberInfo.client_ids);
            } else if (userProfile?.client_ids && userProfile.client_ids.length > 0) {
               finalProfile.client_ids = userProfile.client_ids;
               fetchCompanies(userProfile.client_ids);
            }

            setProfile(finalProfile);
            setFullName(data.full_name || '');
            setPhone(data.phone || '');
            setLocation(data.location || '');
            setOrgName(data.org_name || '');
            setJobTitle(data.job_title || '');
            setRole(data.role || 'gestor');

            if (data.org_id) {
               fetchOfficeDetails(data.org_id);
               fetchActiveClientsCount(data.org_id);
            }
         }
      } catch (error) {
         console.error('Error fetching profile:', error);
      } finally {
         setLoading(false);
      }
   };

   const handleAvatarClick = () => {
      fileInputRef.current?.click();
   };

   const uploadAvatar = async (event: React.ChangeEvent<HTMLInputElement>) => {
      try {
         setUploadingAvatar(true);

         if (!event.target.files || event.target.files.length === 0) {
            throw new Error('Você deve selecionar uma imagem para fazer upload.');
         }

         const rawFile = event.target.files[0];
         const file = await compressFileIfNeeded(rawFile, { maxWidthOrHeight: 800, maxSizeMB: 0.4 });
         const fileExt = file.name.split('.').pop();
         const fileName = `${profile?.id}/${Date.now()}.${fileExt}`;
         const filePath = `${fileName}`;

         const { error: uploadError } = await supabase.storage
            .from('avatars')
            .upload(filePath, file);

         if (uploadError) {
            throw uploadError;
         }

         const { data: { publicUrl } } = supabase.storage
            .from('avatars')
            .getPublicUrl(filePath);

         const { error: updateError } = await supabase
            .from('profiles')
            .update({ avatar_url: publicUrl })
            .eq('id', profile?.id);

         if (updateError) {
            throw updateError;
         }

         const newProfile = profile ? { ...profile, avatar_url: publicUrl } : null;
         setProfile(newProfile);

         if (onProfileUpdate) onProfileUpdate();

         addToast('success', 'Foto Atualizada', 'Foto de perfil atualizada com sucesso!');
      } catch (error: any) {
         addToast('error', 'Erro no Upload', error.message || 'Erro ao subir imagem.');
      } finally {
         setUploadingAvatar(false);
      }
   };

   const handleUpdateProfile = async () => {
      if (!profile) return;
      setUpdating(true);

      try {
         const updates = {
            full_name: fullName,
            phone,
            location,
            org_name: orgName,
            job_title: jobTitle,
            role: role,
         };

         const { data, error } = await supabase
            .from('profiles')
            .update(updates)
            .eq('id', profile.id)
            .select();

         if (error) {
            if (error.code === '23514') {
               throw new Error('O valor selecionado para o Nível de Acesso é inválido.');
            }
            throw error;
         }

         addToast('success', 'Perfil Atualizado', 'Seus dados de perfil foram atualizados!');

         setProfile(prev => prev ? ({
            ...prev,
            ...updates
         }) : null);

         if (onProfileUpdate) onProfileUpdate();

      } catch (error: any) {
         console.error('Error updating profile:', error);
         addToast('error', 'Erro', error.message || 'Erro ao atualizar perfil.');
      } finally {
         setUpdating(false);
      }
   };

   const handleUpdatePassword = async () => {
      if (!newPassword || !confirmNewPassword || !currentPassword) {
         addToast('warning', 'Dados Incompletos', 'Por favor, preencha todos os campos de senha.');
         return;
      }

      if (newPassword !== confirmNewPassword) {
         addToast('warning', 'Divergência de Senha', 'A nova senha e a confirmação não coincidem.');
         return;
      }

      if (newPassword.length < 6) {
         addToast('warning', 'Senha Curta', 'A nova senha deve ter pelo menos 6 caracteres.');
         return;
      }

      setUpdatingPassword(true);

      try {
         const { error: signInError } = await supabase.auth.signInWithPassword({
            email: profile?.email || '',
            password: currentPassword,
         });

         if (signInError) {
            throw new Error('Senha atual incorreta.');
         }

         const { error: updateError } = await supabase.auth.updateUser({
            password: newPassword,
         });

         if (updateError) {
            throw updateError;
         }

         addToast('success', 'Segurança Atualizada', 'Sua senha foi alterada com sucesso!');
         setCurrentPassword('');
         setNewPassword('');
         setConfirmNewPassword('');
         setShowCurrentPassword(false);
         setShowNewPassword(false);
         setShowConfirmPassword(false);

      } catch (error: any) {
         console.error('Error updating password:', error);
         addToast('error', 'Erro', error.message || 'Erro ao atualizar senha.');
      } finally {
         setUpdatingPassword(false);
      }
   };

   const handleBack = () => {
      if (onBack) {
         onBack();
      } else {
         window.history.back();
      }
   };

   const handleCancelPersonal = () => {
      if (profile) {
         setFullName(profile.full_name || '');
         setPhone(profile.phone || '');
         setLocation(profile.location || '');
         setOrgName(profile.org_name || '');
         setJobTitle(profile.job_title || '');
         setRole(profile.role || 'gestor');
      }
      addToast('info', 'Alterações Descartadas', 'Os dados pessoais foram restaurados.');
   };

   const handleCancelSecurity = () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      addToast('info', 'Campos Limpos', 'Os campos de senha foram cancelados.');
   };

   const handleCancelOffice = () => {
      if (profile?.org_id) {
         fetchOfficeDetails(profile.org_id);
      }
      addToast('info', 'Alterações Descartadas', 'Os dados do escritório foram restaurados.');
   };

   if (loading) {
      return (
         <div className="flex items-center justify-center p-12">
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
         </div>
      );
   }

   return (
      <div className="space-y-6">
         <div className="flex items-center justify-between mb-2 md:mb-0">
            <div className="flex items-center gap-3">
               <div className="p-2 bg-slate-50 dark:bg-slate-800/50 glass-control-pill border border-slate-100 dark:border-slate-700/50 rounded-lg flex-shrink-0 shadow-sm">
                  <ScanFace size={18} className="text-slate-500 dark:text-slate-400" />
               </div>
               <div className="flex flex-col">
                  <h1 className="text-xs sm:text-sm font-black text-slate-500 dark:text-slate-400 tracking-[0.3em] uppercase leading-none">
                     Meu Perfil
                  </h1>
                  <div className="h-0.5 w-6 bg-indigo-500/30 dark:bg-indigo-400/20 mt-1.5 rounded-full" />
               </div>
            </div>

            <Button
               type="button"
               variant="secondary"
               size="sm"
               onClick={handleBack}
               icon={<ArrowLeft size={16} />}
               className="font-semibold text-xs shadow-2xs glass-control-pill"
            >
               Voltar
            </Button>
         </div>

         <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1 space-y-6">
               <Card className="flex flex-col items-center text-center p-8">
                  <input
                     type="file"
                     ref={fileInputRef}
                     onChange={uploadAvatar}
                     className="hidden"
                     accept="image/*"
                  />

                  <div
                     className="relative mb-4 group cursor-pointer"
                     onClick={handleAvatarClick}
                  >
                     <div className="w-32 h-32 rounded-full bg-indigo-600 flex items-center justify-center text-4xl text-white font-bold border-4 border-white dark:border-slate-800 shadow-lg overflow-hidden relative">
                        {uploadingAvatar ? (
                           <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                              <Loader2 className="w-8 h-8 text-white animate-spin" />
                           </div>
                        ) : null}

                        {profile?.avatar_url ? (
                           <img src={profile.avatar_url} alt={profile.full_name || 'User'} className="w-full h-full object-cover" />
                        ) : (
                           (profile?.full_name || 'U').substring(0, 2).toUpperCase()
                        )}
                     </div>
                     <div className="absolute bottom-0 right-0 p-2 bg-indigo-600 rounded-full text-white border-2 border-white dark:border-slate-800 shadow-sm group-hover:scale-110 transition-transform">
                        <Camera size={16} />
                     </div>
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">{profile?.full_name || 'Usuário'}</h2>
                  <p className="text-slate-500 dark:text-slate-400 capitalize">{profile?.job_title || profile?.role || 'Usuário'}</p>
                  {profile?.role !== 'cliente' && profile?.org_name && (
                     <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-1 font-medium">{profile.org_name}</p>
                  )}

                  <div className="w-full mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-3">
                     <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
                        <Mail size={16} className="text-slate-400" /> {profile?.email}
                     </div>
                     {profile?.phone && (
                        <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
                           <Phone size={16} className="text-slate-400" /> {profile.phone}
                        </div>
                     )}
                     {profile?.location && (
                        <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
                           <MapPin size={16} className="text-slate-400" /> {profile.location}
                        </div>
                     )}
                  </div>
               </Card>
            </div>

            <div className="lg:col-span-2">
               <div className="bg-white dark:bg-slate-900 glass-surface border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm min-h-[500px]">
                  {/* Barra de Abas no estilo moderno padrão do formulário de clientes */}
                  <div className="bg-slate-50/70 dark:bg-slate-900/60 glass-card-inset border-b border-slate-200/80 dark:border-slate-800 p-2 sm:p-2.5 overflow-x-auto custom-scrollbar">
                     <div className="flex items-center gap-1.5 sm:gap-2 w-max sm:w-auto">
                        {/* Aba: Dados Pessoais */}
                        <button
                           type="button"
                           onClick={() => setActiveTab('personal')}
                           className={`group relative flex items-center gap-2 px-3.5 py-2 rounded-xl font-bold text-xs tracking-wide transition-all duration-200 select-none whitespace-nowrap cursor-pointer ${
                              activeTab === 'personal'
                                 ? 'bg-white dark:bg-slate-800 glass-control-pill text-indigo-600 dark:text-indigo-400 shadow-sm border border-slate-200/90 dark:border-slate-700 ring-1 ring-indigo-500/10'
                                 : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/50 border border-transparent'
                           }`}
                        >
                           <span className={`p-1 rounded-lg transition-colors ${
                              activeTab === 'personal'
                                 ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                                 : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                           }`}>
                              <User size={14} strokeWidth={activeTab === 'personal' ? 2.3 : 1.8} />
                           </span>
                           <span className="text-[11px] font-black uppercase tracking-wider">Dados Pessoais</span>
                        </button>

                        {/* Aba: Segurança */}
                        <button
                           type="button"
                           onClick={() => setActiveTab('security')}
                           className={`group relative flex items-center gap-2 px-3.5 py-2 rounded-xl font-bold text-xs tracking-wide transition-all duration-200 select-none whitespace-nowrap cursor-pointer ${
                              activeTab === 'security'
                                 ? 'bg-white dark:bg-slate-800 glass-control-pill text-indigo-600 dark:text-indigo-400 shadow-sm border border-slate-200/90 dark:border-slate-700 ring-1 ring-indigo-500/10'
                                 : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/50 border border-transparent'
                           }`}
                        >
                           <span className={`p-1 rounded-lg transition-colors ${
                              activeTab === 'security'
                                 ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                                 : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                           }`}>
                              <Shield size={14} strokeWidth={activeTab === 'security' ? 2.3 : 1.8} />
                           </span>
                           <span className="text-[11px] font-black uppercase tracking-wider">Segurança</span>
                        </button>

                        {/* Aba: Minhas Empresas (condicional) */}
                        {profile?.client_ids && profile.client_ids.length > 0 && (
                           <button
                              type="button"
                              onClick={() => setActiveTab('companies')}
                              className={`group relative flex items-center gap-2 px-3.5 py-2 rounded-xl font-bold text-xs tracking-wide transition-all duration-200 select-none whitespace-nowrap cursor-pointer ${
                                 activeTab === 'companies'
                                    ? 'bg-white dark:bg-slate-800 glass-control-pill text-indigo-600 dark:text-indigo-400 shadow-sm border border-slate-200/90 dark:border-slate-700 ring-1 ring-indigo-500/10'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/50 border border-transparent'
                              }`}
                           >
                              <span className={`p-1 rounded-lg transition-colors ${
                                 activeTab === 'companies'
                                    ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                                    : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                              }`}>
                                 <Building2 size={14} strokeWidth={activeTab === 'companies' ? 2.3 : 1.8} />
                              </span>
                              <span className="text-[11px] font-black uppercase tracking-wider">Minhas Empresas</span>
                              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black transition-colors ${
                                 activeTab === 'companies'
                                    ? 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                                    : 'bg-slate-200/70 dark:bg-slate-700/70 text-slate-600 dark:text-slate-400'
                              }`}>
                                 {profile.client_ids.length}
                              </span>
                           </button>
                        )}

                        {/* Aba: Escritório (condicional) */}
                        {profile?.role !== 'cliente' && (
                           <button
                              type="button"
                              onClick={() => setActiveTab('office')}
                              className={`group relative flex items-center gap-2 px-3.5 py-2 rounded-xl font-bold text-xs tracking-wide transition-all duration-200 select-none whitespace-nowrap cursor-pointer ${
                                 activeTab === 'office'
                                    ? 'bg-white dark:bg-slate-800 glass-control-pill text-indigo-600 dark:text-indigo-400 shadow-sm border border-slate-200/90 dark:border-slate-700 ring-1 ring-indigo-500/10'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/50 border border-transparent'
                              }`}
                           >
                              <span className={`p-1 rounded-lg transition-colors ${
                                 activeTab === 'office'
                                    ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                                    : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                              }`}>
                                 <Building2 size={14} strokeWidth={activeTab === 'office' ? 2.3 : 1.8} />
                              </span>
                              <span className="text-[11px] font-black uppercase tracking-wider">Escritório</span>
                           </button>
                        )}
                     </div>
                  </div>

                  <div className="p-6">
                     {activeTab === 'personal' && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                           <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                              <Input
                                 label="Nome Completo"
                                 value={fullName}
                                 onChange={(e) => setFullName(e.target.value)}
                              />

                              <Input
                                 label="E-mail"
                                 value={profile?.email || ''}
                                 disabled
                                 className="bg-slate-100 dark:bg-slate-800 cursor-not-allowed"
                              />
                              <Input
                                 label="Telefone"
                                 value={phone}
                                 onChange={(e) => setPhone(e.target.value)}
                                 placeholder="(00) 00000-0000"
                              />

                              <Input
                                 label="Cargo (Exibição no Perfil)"
                                 value={jobTitle}
                                 onChange={(e) => setJobTitle(e.target.value)}
                                 placeholder="Ex: CEO, Contador, Gerente"
                              />

                              {profile?.role !== 'cliente' && (
                                 <div className="flex flex-col gap-1.5">
                                    <Select
                                       label="Nível de Acesso (Permissões)"
                                       value={role}
                                       onChange={(e) => setRole(e.target.value)}
                                       disabled={profile?.role === 'operacional'}
                                       options={[
                                          { value: 'gestor', label: 'Gestor (Acesso Completo)' },
                                          { value: 'operacional', label: 'Operacional (Acesso Restrito)' }
                                       ]}
                                    />
                                    {profile?.role === 'operacional' ? (
                                       <span className="text-xs text-amber-600 dark:text-amber-500">
                                          Usuários operacionais não podem alterar o próprio nível de acesso. Contate um gestor.
                                       </span>
                                    ) : (
                                       <span className="text-xs text-slate-500">
                                          Define o acesso a áreas sensíveis como Configurações.
                                       </span>
                                    )}
                                 </div>
                              )}

                              <Input
                                 label="Cidade/Estado"
                                 value={location}
                                 onChange={(e) => setLocation(e.target.value)}
                                 placeholder="São Paulo, SP"
                              />
                           </div>
                           <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                              <Button
                                 type="button"
                                 variant="ghost"
                                 onClick={handleBack}
                                 icon={<ArrowLeft size={16} />}
                              >
                                 Voltar
                              </Button>
                              <div className="flex items-center justify-end gap-3">
                                 <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={handleCancelPersonal}
                                    disabled={updating}
                                    icon={<X size={16} />}
                                 >
                                    Cancelar
                                 </Button>
                                 <Button
                                    type="button"
                                    variant="primary"
                                    icon={updating ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                                    onClick={handleUpdateProfile}
                                    disabled={updating}
                                 >
                                    {updating ? 'Salvando...' : 'Salvar Alterações'}
                                 </Button>
                              </div>
                           </div>
                        </div>
                     )}

                     {activeTab === 'security' && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                           <div>
                              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                 <Shield size={18} className="text-indigo-500" />
                                 Segurança e Senha de Acesso
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                 Altere sua senha de acesso ao sistema. Utilize uma senha segura com letras maiúsculas, números e caracteres especiais.
                              </p>
                           </div>

                           <div className="space-y-4 max-w-md">
                              {/* Senha Atual */}
                              <div className="relative">
                                 <Input
                                    label="Senha Atual"
                                    type={showCurrentPassword ? 'text' : 'password'}
                                    icon={<Key size={16} />}
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    placeholder="Digite sua senha atual para confirmar"
                                    className="pr-10"
                                 />
                                 <div className="absolute right-3 top-[34px]">
                                    <Tooltip content={showCurrentPassword ? 'Ocultar senha' : 'Exibir senha'} position="left">
                                       <button
                                          type="button"
                                          onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                                          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1 cursor-pointer"
                                          aria-label={showCurrentPassword ? 'Ocultar senha' : 'Exibir senha'}
                                       >
                                          {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                       </button>
                                    </Tooltip>
                                 </div>
                              </div>

                              <div className="border-t border-slate-100 dark:border-slate-800/80 my-3"></div>

                              {/* Nova Senha com Medidor de Força */}
                              <div className="space-y-1.5">
                                 <div className="relative">
                                    <Input
                                       label="Nova Senha"
                                       type={showNewPassword ? 'text' : 'password'}
                                       icon={<Lock size={16} />}
                                       value={newPassword}
                                       onChange={(e) => setNewPassword(e.target.value)}
                                       placeholder="Crie uma nova senha forte"
                                       className="pr-10"
                                    />
                                    <div className="absolute right-3 top-[34px]">
                                       <Tooltip content={showNewPassword ? 'Ocultar senha' : 'Exibir senha'} position="left">
                                          <button
                                             type="button"
                                             onClick={() => setShowNewPassword(!showNewPassword)}
                                             className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1 cursor-pointer"
                                             aria-label={showNewPassword ? 'Ocultar senha' : 'Exibir senha'}
                                          >
                                             {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                          </button>
                                       </Tooltip>
                                    </div>
                                 </div>

                                 {/* Medidor de Força da Senha */}
                                 <PasswordStrengthMeter password={newPassword} showRequirements={true} />
                               </div>

                              {/* Confirmar Nova Senha com Feedback */}
                              <div className="space-y-1.5 pt-1">
                                 <div className="relative">
                                    <Input
                                       label="Confirmar Nova Senha"
                                       type={showConfirmPassword ? 'text' : 'password'}
                                       icon={<Lock size={16} />}
                                       value={confirmNewPassword}
                                       onChange={(e) => setConfirmNewPassword(e.target.value)}
                                       placeholder="Repita a nova senha criada"
                                       className="pr-10"
                                    />
                                    <div className="absolute right-3 top-[34px]">
                                       <Tooltip content={showConfirmPassword ? 'Ocultar senha' : 'Exibir senha'} position="left">
                                          <button
                                             type="button"
                                             onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                             className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1 cursor-pointer"
                                             aria-label={showConfirmPassword ? 'Ocultar senha' : 'Exibir senha'}
                                          >
                                             {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                          </button>
                                       </Tooltip>
                                    </div>
                                 </div>

                                 {confirmNewPassword.length > 0 && (
                                    <div className="flex items-center gap-1.5 text-xs font-medium pt-0.5">
                                       {confirmNewPassword === newPassword ? (
                                          <span className="text-emerald-500 flex items-center gap-1">
                                             <Check size={14} className="stroke-[2.5]" />
                                             As senhas coincidem perfeitamente
                                          </span>
                                       ) : (
                                          <span className="text-rose-500 flex items-center gap-1">
                                             <X size={14} className="stroke-[2.5]" />
                                             A confirmação não coincide com a nova senha
                                          </span>
                                       )}
                                    </div>
                                 )}
                              </div>
                           </div>

                                                      <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                                 Notificações no Dispositivo (Web Push)
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                                 Receba alertas em tempo real no seu smartphone ou navegador mesmo com o aplicativo fechado.
                              </p>
                              {profile?.id && (
                                 <PushNotificationBanner 
                                    compact 
                                    userId={profile.id} 
                                    orgId={profile.org_id} 
                                 />
                              )}
                           </div>

<div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                              <Button
                                 type="button"
                                 variant="ghost"
                                 onClick={handleBack}
                                 icon={<ArrowLeft size={16} />}
                              >
                                 Voltar
                              </Button>
                              <div className="flex items-center justify-end gap-3">
                                 <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={handleCancelSecurity}
                                    disabled={updatingPassword}
                                    icon={<X size={16} />}
                                 >
                                    Cancelar
                                 </Button>
                                 <Button
                                    type="button"
                                    variant="primary"
                                    icon={updatingPassword ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                                    onClick={handleUpdatePassword}
                                    disabled={updatingPassword || (confirmNewPassword.length > 0 && confirmNewPassword !== newPassword)}
                                 >
                                    {updatingPassword ? 'Atualizando...' : 'Atualizar Segurança'}
                                 </Button>
                              </div>
                           </div>
                        </div>
                     )}

                     {activeTab === 'companies' && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                           <div>
                              <h3 className="text-base font-bold text-slate-900 dark:text-white">Empresas Vinculadas</h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                 Estas são as empresas associadas ao seu perfil de cliente para acesso a guias e relatórios.
                              </p>
                           </div>

                           {loadingCompanies ? (
                              <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                                 <Loader2 size={24} className="animate-spin mb-2 text-indigo-500" />
                                 <span className="text-xs font-bold uppercase tracking-widest">Carregando empresas...</span>
                              </div>
                           ) : companies.length === 0 ? (
                              <div className="py-12 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                                 <p className="text-sm text-slate-500 dark:text-slate-400">Nenhuma empresa vinculada ao seu perfil.</p>
                              </div>
                           ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                 {companies.map((company) => {
                                    const statusStyle = company.status === 'Ativo'
                                       ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-500/20'
                                       : 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400 border border-rose-100 dark:border-rose-500/20';
                                    
                                    const typeStyle = (company.establishment_type || '').toLowerCase() === 'matriz'
                                       ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-400 border border-violet-100 dark:border-violet-500/20'
                                       : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border border-amber-100 dark:border-amber-500/20';

                                    const regimeLabel = TAX_REGIME_LABELS[company.tax_regime || ''] || company.tax_regime || 'Não informado';

                                    return (
                                       <div 
                                          key={company.id} 
                                          className="bg-white dark:bg-slate-900 glass-card-inset glass-surface-interactive border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between gap-4 group"
                                       >
                                          <div className="space-y-3">
                                             <div className="flex justify-between items-start gap-3">
                                                <div className="min-w-0">
                                                   <h4 className="font-black text-sm text-slate-900 dark:text-white leading-tight truncate">
                                                      {company.company_name}
                                                   </h4>
                                                   {company.trade_name && (
                                                      <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 truncate mt-0.5">
                                                         {company.trade_name}
                                                      </p>
                                                   )}
                                                </div>
                                                
                                                <div className="flex gap-1 shrink-0">
                                                   {company.establishment_type && (
                                                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${typeStyle}`}>
                                                         {company.establishment_type}
                                                      </span>
                                                   )}
                                                   <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${statusStyle}`}>
                                                      {company.status || 'Ativo'}
                                                   </span>
                                                </div>
                                             </div>

                                             <div className="h-[1px] w-full bg-slate-100 dark:bg-slate-800/80" />

                                             <div className="grid grid-cols-2 gap-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                                                <div className="flex flex-col gap-0.5">
                                                   <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">CNPJ</span>
                                                   <span className="font-mono text-slate-800 dark:text-slate-200 font-bold select-all">
                                                      {company.document || 'Não cadastrado'}
                                                   </span>
                                                </div>
                                                <div className="flex flex-col gap-0.5">
                                                   <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">Localidade</span>
                                                   <span className="text-slate-800 dark:text-slate-200 font-bold truncate">
                                                      {company.city && company.state ? `${company.city} - ${company.state}` : company.city || company.state || 'Não informado'}
                                                   </span>
                                                </div>
                                             </div>
                                          </div>

                                          <div className="bg-slate-50 dark:bg-slate-950 glass-card-inset px-4 py-2.5 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                             <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">Regime Tributário</span>
                                             <span className="px-2.5 py-1 bg-white dark:bg-slate-800 glass-control-pill text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg text-[9px] uppercase font-black tracking-wider shadow-sm">
                                                {regimeLabel}
                                             </span>
                                          </div>
                                       </div>
                                    );
                                 })}
                              </div>
                           )}

                           <div className="flex justify-start pt-4 border-t border-slate-100 dark:border-slate-800">
                              <Button
                                 type="button"
                                 variant="ghost"
                                 onClick={handleBack}
                                 icon={<ArrowLeft size={16} />}
                              >
                                 Voltar
                              </Button>
                           </div>
                        </div>
                     )}

                     {activeTab === 'office' && profile?.role !== 'cliente' && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
                           {loadingOffice ? (
                              <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                                 <Loader2 size={24} className="animate-spin mb-2 text-indigo-500" />
                                 <span className="text-xs font-bold uppercase tracking-widest">Carregando dados do escritório...</span>
                              </div>
                           ) : (
                              <>
                                 <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50/50 dark:bg-slate-950/20 glass-card-inset shadow-sm">
                                    <div 
                                       onClick={() => setIsSection1Expanded(!isSection1Expanded)}
                                       className="flex justify-between items-center px-6 py-4 bg-slate-100/50 dark:bg-slate-900/50 glass-card-inset hover:bg-slate-100 dark:hover:bg-slate-900/80 cursor-pointer transition-colors select-none"
                                    >
                                       <div>
                                          <h3 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-[0.1em] flex items-center gap-2">
                                             <Building2 size={16} className="text-indigo-500" />
                                             Dados do Escritório
                                          </h3>
                                          <p className="text-[11px] text-slate-505 dark:text-slate-400 mt-0.5 font-normal">
                                             {profile?.role === 'gestor' 
                                                ? 'Informações cadastrais e endereço do seu escritório de contabilidade.' 
                                                : 'Informações de contato e localização do escritório que atende você.'}
                                          </p>
                                       </div>
                                       <ChevronDown 
                                          size={20} 
                                          className={`text-slate-400 transition-transform duration-300 ${isSection1Expanded ? 'rotate-180' : ''}`}
                                       />
                                    </div>

                                    <AnimatePresence initial={false}>
                                       {isSection1Expanded && (
                                          <motion.div
                                             initial={{ height: 0, opacity: 0 }}
                                             animate={{ height: 'auto', opacity: 1 }}
                                             exit={{ height: 0, opacity: 0 }}
                                             transition={{ duration: 0.3, ease: 'easeInOut' }}
                                             className="overflow-hidden"
                                          >
                                             <div className="p-6 bg-white/70 dark:bg-slate-900/50 glass-card-clear border-t border-slate-200 dark:border-slate-800">
                                                {profile?.role === 'gestor' ? (
                                                   <div className="space-y-4">
                                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                         <Input
                                                            label="Razão Social"
                                                            value={officeCompanyName}
                                                            onChange={(e) => setOfficeCompanyName(e.target.value)}
                                                            placeholder="Contabilidade Exemplo LTDA"
                                                            required
                                                         />
                                                         <Input
                                                            label="CNPJ ou CPF"
                                                            value={officeDocument}
                                                            onChange={(e) => setOfficeDocument(formatCnpjCpf(e.target.value))}
                                                            placeholder="00.000.000/0001-00 ou 000.000.000-00"
                                                            tooltip="Suporta CPF (11 dígitos) e CNPJ numérico ou alfanumérico"
                                                         />
                                                         <Input
                                                            label="Data de Constituição"
                                                            type="date"
                                                            value={officeConstitutionDate}
                                                            onChange={(e) => setOfficeConstitutionDate(e.target.value)}
                                                         />
                                                         <Input
                                                            label="CEP"
                                                            value={officeZipCode}
                                                            onChange={(e) => handleCepChange(e.target.value)}
                                                            placeholder="00000-000"
                                                         />
                                                      </div>
                                                      
                                                      <div className="h-[1px] w-full bg-slate-100 dark:bg-slate-800/80 my-2" />
                                                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">Endereço Completo</h4>
                                                      
                                                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                                         <div className="md:col-span-2">
                                                            <Input
                                                               label="Rua / Logradouro"
                                                               value={officeStreet}
                                                               onChange={(e) => setOfficeStreet(e.target.value)}
                                                               placeholder="Av. Paulista"
                                                            />
                                                         </div>
                                                         <Input
                                                            label="Número"
                                                            value={officeStreetNumber}
                                                            onChange={(e) => setOfficeStreetNumber(e.target.value)}
                                                            placeholder="123"
                                                         />
                                                         <Input
                                                            label="Complemento"
                                                            value={officeComplement}
                                                            onChange={(e) => setOfficeComplement(e.target.value)}
                                                            placeholder="Apto 45, Bloco B"
                                                         />
                                                         <Input
                                                            label="Bairro"
                                                            value={officeNeighborhood}
                                                            onChange={(e) => setOfficeNeighborhood(e.target.value)}
                                                            placeholder="Centro"
                                                         />
                                                         <div className="grid grid-cols-2 gap-4">
                                                            <Input
                                                               label="Cidade"
                                                               value={officeCity}
                                                               onChange={(e) => setOfficeCity(e.target.value)}
                                                               placeholder="São Paulo"
                                                            />
                                                            <Input
                                                               label="Estado"
                                                               value={officeState}
                                                               onChange={(e) => setOfficeState(e.target.value)}
                                                               placeholder="SP"
                                                            />
                                                         </div>
                                                      </div>

                                                      <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                                                         <Button
                                                            type="button"
                                                            variant="ghost"
                                                            onClick={handleBack}
                                                            icon={<ArrowLeft size={16} />}
                                                         >
                                                            Voltar
                                                         </Button>
                                                         <div className="flex items-center justify-end gap-3">
                                                            <Button
                                                               type="button"
                                                               variant="secondary"
                                                               onClick={handleCancelOffice}
                                                               disabled={savingOffice}
                                                               icon={<X size={16} />}
                                                            >
                                                               Cancelar
                                                            </Button>
                                                            <Button
                                                               type="button"
                                                               variant="primary"
                                                               icon={savingOffice ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                                                               onClick={handleSaveOffice}
                                                               disabled={savingOffice}
                                                            >
                                                               {savingOffice ? 'Salvando Escritório...' : 'Salvar Dados do Escritório'}
                                                            </Button>
                                                         </div>
                                                      </div>
                                                   </div>
                                                ) : (
                                                   <div className="space-y-4">
                                                      {!officeExists ? (
                                                         <p className="text-sm text-slate-500 dark:text-slate-400 italic">As informações do escritório ainda não foram preenchidas pelo administrador.</p>
                                                      ) : (
                                                         <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                            <div className="space-y-4">
                                                               <div>
                                                                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block text-xs">Razão Social</span>
                                                                  <span className="text-sm font-bold text-slate-900 dark:text-white">{officeCompanyName}</span>
                                                               </div>
                                                               <div>
                                                                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block text-xs">Documento (CNPJ/CPF)</span>
                                                                  <span className="text-sm font-mono font-bold text-slate-800 dark:text-slate-200">{officeDocument || 'Não informado'}</span>
                                                               </div>
                                                               {officeConstitutionDate && (
                                                                  <div>
                                                                     <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block text-xs">Data de Constituição</span>
                                                                     <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                                                                        {new Date(officeConstitutionDate + 'T00:00:00').toLocaleDateString('pt-BR')}
                                                                     </span>
                                                                  </div>
                                                               )}
                                                            </div>
                                                            <div className="space-y-4">
                                                               <div>
                                                                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block text-xs">Endereço</span>
                                                                  <span className="text-sm font-bold text-slate-800 dark:text-slate-200 block">
                                                                     {officeStreet}{officeStreetNumber ? `, nº ${officeStreetNumber}` : ''}
                                                                     {officeComplement ? ` - ${officeComplement}` : ''}
                                                                  </span>
                                                                  <span className="text-xs text-slate-500 dark:text-slate-400 block mt-1">
                                                                     {officeNeighborhood ? `${officeNeighborhood}, ` : ''}{officeCity} - {officeState}
                                                                  </span>
                                                                  {officeZipCode && (
                                                                     <span className="text-xs font-mono text-slate-450 block mt-0.5">CEP: {officeZipCode}</span>
                                                                  )}
                                                               </div>
                                                            </div>
                                                         </div>
                                                      )}
                                                      <div className="flex justify-start pt-4 border-t border-slate-100 dark:border-slate-800">
                                                         <Button
                                                            type="button"
                                                            variant="ghost"
                                                            onClick={handleBack}
                                                            icon={<ArrowLeft size={16} />}
                                                         >
                                                            Voltar
                                                         </Button>
                                                      </div>
                                                   </div>
                                                )}
                                             </div>
                                          </motion.div>
                                       )}
                                    </AnimatePresence>
                                 </div>

                                 {profile?.role === 'gestor' && (
                                    <OfficeNfseCertificateCard
                                       orgId={profile.org_id || profile.id}
                                       userId={profile.id}
                                    />
                                 )}

                                 <div className={`border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50/50 dark:bg-slate-950/20 glass-card-inset shadow-sm ${profile?.role !== 'gestor' ? 'hidden' : ''}`}>
                                    <div 
                                       onClick={() => setIsSection2Expanded(!isSection2Expanded)}
                                       className="flex justify-between items-center px-6 py-4 bg-slate-100/50 dark:bg-slate-900/50 glass-card-inset hover:bg-slate-100 dark:hover:bg-slate-900/80 cursor-pointer transition-colors select-none"
                                    >
                                       <div>
                                          <h3 className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-[0.1em] flex items-center gap-2">
                                             <HardDrive size={16} className="text-indigo-500" />
                                             Planos & Contratação
                                          </h3>
                                          <p className="text-[11px] text-slate-505 dark:text-slate-400 mt-0.5 font-normal">
                                             {profile?.role === 'gestor' 
                                                ? 'Dados da sua assinatura do sistema Task Account, consumo de espaço e contrato.' 
                                                : 'Dados contratuais e espaço disponibilizado.'}
                                          </p>
                                       </div>
                                       <ChevronDown 
                                          size={20} 
                                          className={`text-slate-400 transition-transform duration-300 ${isSection2Expanded ? 'rotate-180' : ''}`}
                                       />
                                    </div>

                                    <AnimatePresence initial={false}>
                                       {isSection2Expanded && (
                                          <motion.div
                                             initial={{ height: 0, opacity: 0 }}
                                             animate={{ height: 'auto', opacity: 1 }}
                                             exit={{ height: 0, opacity: 0 }}
                                             transition={{ duration: 0.3, ease: 'easeInOut' }}
                                             className="overflow-hidden"
                                          >
                                             <div className="p-6 bg-white/70 dark:bg-slate-900/50 glass-card-clear border-t border-slate-200 dark:border-slate-800">
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                   <div className="bg-slate-50 dark:bg-slate-950 glass-card-inset rounded-2xl p-6 border border-slate-100 dark:border-slate-800/80 flex flex-col justify-between gap-4">
                                                      <div>
                                                         <div className="flex justify-between items-start">
                                                            <div>
                                                               <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block text-xs">Plano Atual</span>
                                                               <span className="text-2xl font-black bg-gradient-to-r from-indigo-500 to-sky-400 bg-clip-text text-transparent">{officePlanName}</span>
                                                            </div>
                                                            <span className="px-2.5 py-1 bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 border border-indigo-500/20 rounded-full text-[10px] font-black uppercase tracking-wide">
                                                               Assinatura Ativa
                                                            </span>
                                                         </div>

                                                         <div className="mt-4 flex justify-between items-end">
                                                            <div>
                                                               <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block text-xs">Valor Mensal</span>
                                                               <span className="text-xl font-bold text-slate-900 dark:text-white">
                                                                  {officePlanName === 'Elite' ? 'Sob Consulta' : `R$ ${officePlanValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
                                                               </span>
                                                            </div>
                                                            {profile?.role === 'gestor' && (
                                                               <button
                                                                  onClick={() => {
                                                                     setSelectedNewPlan(officePlanName);
                                                                     setPlanChangeError(null);
                                                                     setIsPlanModalOpen(true);
                                                                  }}
                                                                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-black uppercase tracking-wider transition-all active:scale-95 shadow-md shrink-0 cursor-pointer"
                                                               >
                                                                  Upgrade Plano
                                                               </button>
                                                            )}
                                                         </div>
                                                      </div>

                                                      <div className="border-t border-slate-200/50 dark:border-slate-800/50 pt-4">
                                                         <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-2 text-xs">Contrato de Prestação de Serviços</span>
                                                         {officeContractUrl ? (
                                                            <div className="flex items-center gap-3">
                                                               <a
                                                                  href={officeContractUrl}
                                                                  target="_blank"
                                                                  rel="noopener noreferrer"
                                                                  className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-bold transition-colors shadow-sm"
                                                               >
                                                                  <FileText size={14} /> Ver Contrato (PDF) <ExternalLink size={12} />
                                                               </a>
                                                               {profile?.role === 'gestor' && (
                                                                  <button
                                                                     onClick={() => contractInputRef.current?.click()}
                                                                     className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                                                                  >
                                                                     Substituir PDF
                                                                  </button>
                                                               )}
                                                            </div>
                                                         ) : (
                                                            <div>
                                                               <p className="text-xs text-slate-500 dark:text-slate-400 italic mb-2">Contrato em formato PDF ainda não anexado.</p>
                                                               {profile?.role === 'gestor' && (
                                                                  <button
                                                                     onClick={() => contractInputRef.current?.click()}
                                                                     className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-100 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                                                                  >
                                                                     <Upload size={14} /> Anexar PDF do Contrato
                                                                  </button>
                                                               )}
                                                            </div>
                                                         )}
                                                         
                                                         <input
                                                            type="file"
                                                            ref={contractInputRef}
                                                            onChange={handleContractUpload}
                                                            className="hidden"
                                                            accept="application/pdf"
                                                         />
                                                         {uploadingContract && (
                                                            <span className="text-xs text-indigo-500 flex items-center gap-1.5 mt-2 font-medium">
                                                               <Loader2 size={12} className="animate-spin" /> Enviando PDF do contrato...
                                                            </span>
                                                         )}
                                                      </div>
                                                   </div>

                                                   <div className="bg-slate-50 dark:bg-slate-950 glass-card-inset rounded-2xl p-6 border border-slate-100 dark:border-slate-800/80 flex flex-col justify-between">
                                                      <div>
                                                         {(() => {
                                                            const storagePercent = calculateStoragePercentage(officeStorageUsedBytes, officeStorageLimitGb);
                                                            const storageStatus = getStorageUsageStatus(storagePercent);
                                                            return (
                                                               <>
                                                                  <div className="flex justify-between items-center mb-3">
                                                                     <div>
                                                                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block text-xs">Armazenamento do Storage</span>
                                                                        <span className="text-base font-bold text-slate-900 dark:text-white">Uso de Dados</span>
                                                                     </div>
                                                                     <div className="flex items-center gap-2">
                                                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${storageStatus.badgeColor}`}>
                                                                           {storagePercent.toFixed(1)}% em uso
                                                                        </span>
                                                                        <HardDrive size={20} className="text-slate-400" />
                                                                     </div>
                                                                  </div>

                                                                  <div className="space-y-2 mt-4">
                                                                     <div className="w-full h-3.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden relative border border-slate-300/30 dark:border-slate-700/30">
                                                                        <div 
                                                                           className={`h-full bg-gradient-to-r ${storageStatus.barGradient} rounded-full transition-all duration-500`}
                                                                           style={{ width: `${storagePercent}%` }}
                                                                        />
                                                                     </div>
                                                                     <div className="flex justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                                                                        <span>{formatStorageUsed(officeStorageUsedBytes)} utilizados</span>
                                                                        <span>{officeStorageLimitGb} GB totais</span>
                                                                     </div>
                                                                  </div>

                                                                  {storagePercent >= 80 && (
                                                                     <div className="mt-3 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs flex items-center gap-2">
                                                                        <span className="text-xs">⚠️</span>
                                                                        <span>Atenção: Seu escritório consumiu {storagePercent.toFixed(1)}% da capacidade contratada. Considere fazer upgrade.</span>
                                                                     </div>
                                                                  )}
                                                               </>
                                                            );
                                                         })()}

                                                         <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-4 leading-normal text-xs font-normal">
                                                            * Backup por 5 anos incluso na sua licença contábil. Cobrança adicional de R$ 9,99 para cada 1GB excedente de armazenamento.
                                                         </p>
                                                      </div>
                                                   </div>
                                                </div>
                                             </div>
                                          </motion.div>
                                       )}
                                    </AnimatePresence>
                                 </div>
                              </>
                           )}
                        </div>
                     )}

                     <Modal
                        isOpen={isPlanModalOpen}
                        onClose={() => setIsPlanModalOpen(false)}
                        title="Alterar Plano Contratado"
                        size="lg"
                        footer={
                           <div className="flex gap-3">
                              <button
                                 onClick={() => setIsPlanModalOpen(false)}
                                 className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold transition-colors border border-slate-300/50 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700 cursor-pointer"
                              >
                                 Cancelar
                              </button>
                              <button
                                 onClick={handleConfirmPlanChange}
                                 disabled={!!planChangeError || selectedNewPlan === officePlanName}
                                 className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-colors cursor-pointer ${
                                    !!planChangeError || selectedNewPlan === officePlanName
                                       ? 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-600 cursor-not-allowed border border-slate-200 dark:border-slate-700'
                                       : getPlanConfig(selectedNewPlan).storageLimitGb < getPlanConfig(officePlanName).storageLimitGb
                                          ? 'bg-amber-600 hover:bg-amber-500 text-white shadow-sm'
                                          : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                                 }`}
                              >
                                 {selectedNewPlan === officePlanName 
                                    ? 'Plano Atual' 
                                    : getPlanConfig(selectedNewPlan).storageLimitGb < getPlanConfig(officePlanName).storageLimitGb 
                                       ? 'Confirmar Downgrade' 
                                       : 'Confirmar Upgrade'}
                              </button>
                           </div>
                        }
                     >
                        <div className="space-y-6">
                           <div>
                              <p className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                                 Escolha o plano de destino. Se for um downgrade, o sistema validará os limites de clientes cadastrados e de armazenamento contratado.
                              </p>
                           </div>

                           <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {PLANS_LIST.map((p) => {
                                 const isCurrent = p.name === officePlanName;
                                 const isSelected = p.name === selectedNewPlan;
                                 
                                 let cardStyle = 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950';
                                 if (isCurrent) cardStyle = 'border-indigo-500/80 bg-indigo-50/10 dark:bg-indigo-500/5 ring-1 ring-indigo-500/30';
                                 else if (isSelected) cardStyle = 'border-emerald-500 bg-emerald-50/10 dark:bg-emerald-500/5 ring-1 ring-emerald-500/30';

                                 return (
                                    <div
                                       key={p.name}
                                       onClick={() => validatePlanChange(p.name)}
                                       className={`p-4 border rounded-2xl cursor-pointer hover:border-slate-400 dark:hover:border-slate-700 transition-all flex flex-col justify-between ${cardStyle}`}
                                    >
                                       <div className="flex justify-between items-start">
                                          <div>
                                             <span className="font-black text-sm text-slate-900 dark:text-white block">{p.name}</span>
                                             <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block font-normal">{p.shortDesc}</span>
                                          </div>
                                          {isCurrent && (
                                             <span className="px-2 py-0.5 bg-indigo-600 text-white rounded-full text-[8px] font-black uppercase tracking-wider shrink-0">
                                                Atual
                                             </span>
                                          )}
                                       </div>
                                       <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-baseline">
                                          <span className="text-xs text-slate-400 font-normal">Mensalidade</span>
                                          <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                                             {p.isCustomPrice || p.price === 0 ? 'Sob Consulta' : `R$ ${p.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
                                          </span>
                                       </div>
                                    </div>
                                 );
                              })}
                           </div>

                           {planChangeError ? (
                              <div className="p-4 bg-rose-50 border border-rose-200 dark:bg-rose-950/20 dark:border-rose-900/30 rounded-xl flex items-start gap-3 text-rose-800 dark:text-rose-400 text-xs leading-relaxed animate-in fade-in font-normal">
                                 <span className="font-bold text-xs shrink-0">⚠️ Limite Excedido:</span>
                                 <span>{planChangeError}</span>
                              </div>
                           ) : (
                              selectedNewPlan !== officePlanName && selectedNewPlan && (
                                 <div className="p-4 bg-emerald-50 border border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-900/30 rounded-xl flex items-start gap-3 text-emerald-800 dark:text-emerald-400 text-xs leading-relaxed animate-in fade-in font-normal">
                                    <span className="font-bold text-xs shrink-0">✨ Autorizado:</span>
                                    <span>
                                       {getPlanConfig(selectedNewPlan).storageLimitGb >= getPlanConfig(officePlanName).storageLimitGb
                                          ? `Upgrade disponível! Os limites do seu escritório serão expandidos para acomodar as novas demandas de serviço.`
                                          : `Downgrade disponível! Seu escritório cumpre todas as regras e limites do plano de destino.`
                                       }
                                    </span>
                                 </div>
                              )
                           )}
                        </div>
                     </Modal>
                  </div>
               </div>
            </div>
         </div>
      </div>
   );
};
