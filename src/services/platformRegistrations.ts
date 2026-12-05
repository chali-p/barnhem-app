import { CloudUser, supabase } from '../supabase';
import {
  AutomationAddonId,
  OrganizationPresetId,
  PlatformRegistration,
  RegistrationApplicationType,
  RegistrationStatus,
} from '../types/barnhem';
import { TABLE_BARNHEM_SETTINGS } from './supabaseSync';

const REG_PREFIX = 'registration__';

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function mapRowToRegistration(raw: Record<string, unknown>, rowId: string): PlatformRegistration {
  const uid = typeof raw.uid === 'string' ? raw.uid : rowId.replace(REG_PREFIX, '');
  return {
    uid,
    email: typeof raw.email === 'string' ? raw.email : '',
    applicantName: typeof raw.applicantName === 'string' ? raw.applicantName : '',
    nickname: typeof raw.nickname === 'string' ? raw.nickname : '',
    organizationName: typeof raw.organizationName === 'string' ? raw.organizationName : '',
    applicationType:
      raw.applicationType === 'apply_staff' ? 'apply_staff' : 'open_organization',
    organizationPreset:
      raw.organizationPreset === 'foundation_care' ? 'foundation_care' : undefined,
    automationAddons: Array.isArray(raw.automationAddons)
      ? (raw.automationAddons.filter((x): x is AutomationAddonId => typeof x === 'string') as AutomationAddonId[])
      : undefined,
    contactInfo: typeof raw.contactInfo === 'string' ? raw.contactInfo : '',
    experienceOrSize:
      typeof raw.experienceOrSize === 'string' ? raw.experienceOrSize : '',
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    status:
      raw.status === 'interview' ||
      raw.status === 'approved' ||
      raw.status === 'rejected'
        ? raw.status
        : 'pending',
    assignedOrgId:
      typeof raw.assignedOrgId === 'string' ? raw.assignedOrgId : `org_${uid}`,
    adminNote: typeof raw.adminNote === 'string' ? raw.adminNote : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

export function subscribeMyRegistration(
  uid: string,
  onUpdate: (reg: PlatformRegistration | null) => void
): () => void {
  if (!supabase) {
    onUpdate(null);
    return () => {};
  }
  const client = supabase;
  let cancelled = false;
  const rowId = `${REG_PREFIX}${uid}`;

  const load = async () => {
    if (cancelled) return;
    const { data, error } = await client
      .from(TABLE_BARNHEM_SETTINGS)
      .select('id, data, updated_at')
      .eq('id', rowId)
      .maybeSingle();
    if (cancelled) return;
    if (error || !data) {
      onUpdate(null);
      return;
    }
    const payload = ((data.data as Record<string, unknown>)?.payload ?? data.data ?? {}) as Record<string, unknown>;
    onUpdate(mapRowToRegistration(payload, data.id as string));
  };

  void load();

  const channel = client
    .channel(`my_reg_rt_${uid}_${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: TABLE_BARNHEM_SETTINGS,
        filter: `id=eq.${rowId}`,
      },
      () => {
        if (!cancelled) void load();
      }
    )
    .subscribe();

  return () => {
    cancelled = true;
    void client.removeChannel(channel);
  };
}

export function subscribeAllRegistrationsForAdmin(
  onUpdate: (regs: PlatformRegistration[]) => void
): () => void {
  if (!supabase) {
    onUpdate([]);
    return () => {};
  }
  const client = supabase;
  let cancelled = false;
  const load = async () => {
    if (cancelled) return;
    const { data, error } = await client
      .from(TABLE_BARNHEM_SETTINGS)
      .select('id, data, updated_at')
      .like('id', `${REG_PREFIX}%`);
    if (cancelled) return;
    if (error || !data) {
      onUpdate([]);
      return;
    }
    const list = data.map((row) => {
      const payload = ((row.data as Record<string, unknown>)?.payload ?? row.data ?? {}) as Record<string, unknown>;
      return mapRowToRegistration(payload, row.id as string);
    });
    list.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''));
    onUpdate(list);
  };

  void load();

  const channel = client
    .channel(`all_regs_rt_${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: TABLE_BARNHEM_SETTINGS,
      },
      (payload) => {
        if (cancelled) return;
        const changedId =
          ((payload.new as { id?: string } | undefined)?.id ??
            (payload.old as { id?: string } | undefined)?.id) ||
          '';
        if (changedId.startsWith(REG_PREFIX)) {
          void load();
        }
      }
    )
    .subscribe();

  return () => {
    cancelled = true;
    void client.removeChannel(channel);
  };
}

export interface RegistrationFormInput {
  applicantName: string;
  nickname: string;
  organizationName: string;
  applicationType: RegistrationApplicationType;
  organizationPreset?: OrganizationPresetId;
  automationAddons?: AutomationAddonId[];
  contactInfo: string;
  experienceOrSize: string;
  notes: string;
}

export async function submitPlatformRegistration(
  user: CloudUser,
  input: RegistrationFormInput
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (!user.email) throw new Error('Verified email address is required.');
  const rowId = `${REG_PREFIX}${user.uid}`;
  const nowIso = new Date().toISOString();
  const payload = {
    uid: user.uid,
    email: clampStr(user.email, 200),
    applicantName: clampStr(input.applicantName, 120),
    nickname: clampStr(input.nickname, 64),
    organizationName: clampStr(input.organizationName, 140),
    applicationType: input.applicationType,
    ...(input.organizationPreset ? { organizationPreset: input.organizationPreset } : {}),
    ...(Array.isArray(input.automationAddons)
      ? { automationAddons: input.automationAddons.slice(0, 10) }
      : {}),
    contactInfo: clampStr(input.contactInfo, 160),
    experienceOrSize: clampStr(input.experienceOrSize, 240),
    notes: clampStr(input.notes, 600),
    status: 'pending' as const,
    assignedOrgId: `org_${user.uid}`.slice(0, 128),
    adminNote: '',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const { error } = await supabase.from(TABLE_BARNHEM_SETTINGS).insert({
    id: rowId,
    data: { recordType: 'registration', payload },
    created_by: user.id,
    updated_by: user.id,
  });
  if (error) throw new Error(error.message);
}

export async function updateMyRegistrationDetails(
  uid: string,
  input: RegistrationFormInput
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const rowId = `${REG_PREFIX}${uid}`;
  const { data: existing, error: selErr } = await supabase
    .from(TABLE_BARNHEM_SETTINGS)
    .select('id, data')
    .eq('id', rowId)
    .single();
  if (selErr) throw new Error(selErr.message);

  const prevPayload = ((existing?.data as Record<string, unknown>)?.payload ?? {}) as Record<string, unknown>;
  const nextPayload = {
    ...prevPayload,
    applicantName: clampStr(input.applicantName, 120),
    nickname: clampStr(input.nickname, 64),
    organizationName: clampStr(input.organizationName, 140),
    applicationType: input.applicationType,
    ...(input.organizationPreset ? { organizationPreset: input.organizationPreset } : {}),
    ...(Array.isArray(input.automationAddons)
      ? { automationAddons: input.automationAddons.slice(0, 10) }
      : {}),
    contactInfo: clampStr(input.contactInfo, 160),
    experienceOrSize: clampStr(input.experienceOrSize, 240),
    notes: clampStr(input.notes, 600),
    updatedAt: new Date().toISOString(),
  };

  const { error } = await supabase
    .from(TABLE_BARNHEM_SETTINGS)
    .update({ data: { recordType: 'registration', payload: nextPayload } })
    .eq('id', rowId);
  if (error) throw new Error(error.message);
}

export async function reviewRegistrationByAdmin(
  uid: string,
  params: {
    status: RegistrationStatus;
    assignedOrgId: string;
    adminNote: string;
  }
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const rowId = `${REG_PREFIX}${uid}`;
  const { data: existing, error: selErr } = await supabase
    .from(TABLE_BARNHEM_SETTINGS)
    .select('id, data')
    .eq('id', rowId)
    .single();
  if (selErr) throw new Error(selErr.message);

  const prevPayload = ((existing?.data as Record<string, unknown>)?.payload ?? {}) as Record<string, unknown>;
  const nextPayload = {
    ...prevPayload,
    status: params.status,
    assignedOrgId: clampStr(params.assignedOrgId || `org_${uid}`, 128),
    adminNote: clampStr(params.adminNote, 500),
    updatedAt: new Date().toISOString(),
  };

  const { error } = await supabase
    .from(TABLE_BARNHEM_SETTINGS)
    .update({ data: { recordType: 'registration', payload: nextPayload } })
    .eq('id', rowId);
  if (error) throw new Error(error.message);
}

export async function deleteRegistrationByAdmin(uid: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from(TABLE_BARNHEM_SETTINGS)
    .delete()
    .eq('id', `${REG_PREFIX}${uid}`);
  if (error) throw new Error(error.message);
}
