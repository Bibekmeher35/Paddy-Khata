import { Farmer } from '../types';

export function normalizePhone(phone: string | null | undefined): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
}

export interface FarmerContactOption {
  label: string;
  name: string;
  phone: string;
  isPrimary: boolean;
}

export function getFarmerDisplayNames(farmer: Farmer): string {
  if (farmer.account_type !== 'joint' || !farmer.joint_holders?.length) {
    return farmer.primary_name;
  }
  const extraNames = farmer.joint_holders
    .map((h) => h.name.trim())
    .filter(Boolean);
  if (extraNames.length === 0) return farmer.primary_name;
  return `${farmer.primary_name} & ${extraNames.join(', ')}`;
}

export function getFarmerAllContacts(farmer: Farmer): FarmerContactOption[] {
  const contacts: FarmerContactOption[] = [
    {
      label: farmer.account_type === 'joint' ? 'Primary Holder' : 'Account Holder',
      name: farmer.primary_name,
      phone: farmer.primary_phone,
      isPrimary: true,
    },
  ];
  if (farmer.account_type === 'joint' && Array.isArray(farmer.joint_holders)) {
    farmer.joint_holders.forEach((holder, idx) => {
      if (holder.name.trim() || holder.phone.trim()) {
        contacts.push({
          label: `Joint Holder #${idx + 2}`,
          name: holder.name.trim() || `Holder ${idx + 2}`,
          phone: holder.phone.trim(),
          isPrimary: false,
        });
      }
    });
  }
  return contacts;
}

export function getFarmerAllPhonesText(farmer: Farmer): string {
  return getFarmerAllContacts(farmer)
    .map((c) => `${c.name}: ${c.phone}`)
    .join(' | ');
}

export function farmerMatchesSearch(farmer: Farmer, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const qNorm = normalizePhone(q);

  if (farmer.primary_name.toLowerCase().includes(q)) return true;
  if (farmer.primary_phone.toLowerCase().includes(q)) return true;
  if (qNorm && normalizePhone(farmer.primary_phone).includes(qNorm)) return true;
  if (farmer.address.toLowerCase().includes(q)) return true;
  if (farmer.email && farmer.email.toLowerCase().includes(q)) return true;

  if (Array.isArray(farmer.joint_holders)) {
    return farmer.joint_holders.some((jh) => {
      const nameMatch = jh.name.toLowerCase().includes(q);
      const phoneMatch =
        jh.phone.toLowerCase().includes(q) ||
        (qNorm ? normalizePhone(jh.phone).includes(qNorm) : false);
      return nameMatch || phoneMatch;
    });
  }
  return false;
}

export function matchFarmerByIdentifier(
  farmers: Farmer[],
  identifier: string
): { farmer: Farmer; matchedHolderName: string } | null {
  const trimmed = identifier.trim();
  if (!trimmed) return null;
  const normInput = normalizePhone(trimmed);
  const lowerInput = trimmed.toLowerCase();

  for (const farmer of farmers) {
    if (normInput && normalizePhone(farmer.primary_phone) === normInput) {
      return { farmer, matchedHolderName: farmer.primary_name };
    }
    if (farmer.email && farmer.email.trim().toLowerCase() === lowerInput) {
      return { farmer, matchedHolderName: farmer.primary_name };
    }
    if (farmer.account_type === 'joint' && Array.isArray(farmer.joint_holders)) {
      const matched = farmer.joint_holders.find(
        (jh) => normInput && normalizePhone(jh.phone) === normInput
      );
      if (matched) {
        return { farmer, matchedHolderName: matched.name || farmer.primary_name };
      }
    }
  }
  return null;
}
