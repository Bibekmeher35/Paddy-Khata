import { useLocalSearchParams, useRouter } from 'expo-router';
import { Plus, Save, Trash2, User, Users } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ScreenHeader } from '../../../src/components/ScreenHeader';
import { useData } from '../../../src/context/DataContext';
import { AccountType, JointHolder } from '../../../src/types';

export default function FarmerFormScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { farmers, saveFarmer } = useData();

  const existing = id ? farmers.find((f) => f.id === id) : undefined;

  const [accountType, setAccountType] = useState<AccountType>('individual');
  const [primaryName, setPrimaryName] = useState('');
  const [primaryPhone, setPrimaryPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [jointHolders, setJointHolders] = useState<JointHolder[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (existing) {
      setAccountType(existing.account_type);
      setPrimaryName(existing.primary_name);
      setPrimaryPhone(existing.primary_phone);
      setEmail(existing.email || '');
      setAddress(existing.address);
      setNotes(existing.notes || '');
      setJointHolders(
        existing.joint_holders.length > 0
          ? existing.joint_holders
          : existing.account_type === 'joint'
          ? [{ name: '', phone: '' }]
          : []
      );
    } else {
      setAccountType('individual');
      setPrimaryName('');
      setPrimaryPhone('');
      setEmail('');
      setAddress('');
      setNotes('');
      setJointHolders([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing?.id]);

  const handleToggleType = (type: AccountType) => {
    setAccountType(type);
    if (type === 'joint' && jointHolders.length === 0) {
      setJointHolders([{ name: '', phone: '' }]);
    }
  };

  const addJointHolderRow = () => {
    setJointHolders((prev) => [...prev, { name: '', phone: '' }]);
  };

  const updateJointHolder = (idx: number, field: keyof JointHolder, value: string) => {
    setJointHolders((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const removeJointHolder = (idx: number) => {
    setJointHolders((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async () => {
    setErrorMsg(null);
    if (!primaryName.trim()) {
      setErrorMsg('Primary Farmer Name is required.');
      return;
    }
    if (!primaryPhone.trim() || primaryPhone.replace(/\D/g, '').length < 7) {
      setErrorMsg('Please enter a valid Primary Phone Number.');
      return;
    }
    if (!address.trim()) {
      setErrorMsg('Full Address (village / landmark) is required.');
      return;
    }

    let cleanJoint: JointHolder[] = [];
    if (accountType === 'joint') {
      cleanJoint = jointHolders
        .map((h) => ({ name: h.name.trim(), phone: h.phone.trim() }))
        .filter((h) => h.name || h.phone);

      if (cleanJoint.length === 0) {
        setErrorMsg('Please add at least one Joint Holder (Name + Phone) for a Joint Account.');
        return;
      }
      const incomplete = cleanJoint.find(
        (h) => !h.name || h.phone.replace(/\D/g, '').length < 7
      );
      if (incomplete) {
        setErrorMsg('Every Joint Holder must have both a Name and a valid Phone Number.');
        return;
      }
    }

    setSaving(true);
    try {
      const saved = await saveFarmer({
        id: existing?.id,
        account_type: accountType,
        primary_name: primaryName,
        primary_phone: primaryPhone,
        email,
        joint_holders: cleanJoint,
        address,
        notes,
      });
      router.replace({
        pathname: '/(collector)/farmers/[id]',
        params: { id: saved.id },
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save farmer.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View className="flex-1 bg-slate-50">
      <ScreenHeader
        title={existing ? 'Edit Farmer Account' : 'Add New Farmer'}
        subtitle={
          existing ? `Updating ${existing.primary_name}` : 'Individual or Joint Khata Account'
        }
        showBack
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="mx-auto w-full max-w-2xl rounded-2xl border border-slate-300 bg-white p-5">
            {errorMsg ? (
              <View className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3">
                <Text className="text-sm font-bold text-red-900">{errorMsg}</Text>
              </View>
            ) : null}

            {/* Account Type Toggle */}
            <Text className="mb-1.5 text-xs font-extrabold uppercase text-slate-600">
              Account Type
            </Text>
            <View className="mb-4 flex-row gap-2.5">
              <Pressable
                onPress={() => handleToggleType('individual')}
                className={`min-h-[50px] flex-1 flex-row items-center justify-center rounded-xl border-2 px-3 ${
                  accountType === 'individual'
                    ? 'border-emerald-900 bg-emerald-900'
                    : 'border-slate-300 bg-slate-50'
                }`}
              >
                <User
                  size={18}
                  color={accountType === 'individual' ? '#FFFFFF' : '#334155'}
                />
                <Text
                  className={`ml-2 text-sm font-extrabold ${
                    accountType === 'individual' ? 'text-white' : 'text-slate-700'
                  }`}
                >
                  Individual Account
                </Text>
              </Pressable>

              <Pressable
                onPress={() => handleToggleType('joint')}
                className={`min-h-[50px] flex-1 flex-row items-center justify-center rounded-xl border-2 px-3 ${
                  accountType === 'joint'
                    ? 'border-emerald-900 bg-emerald-900'
                    : 'border-slate-300 bg-slate-50'
                }`}
              >
                <Users
                  size={18}
                  color={accountType === 'joint' ? '#FFFFFF' : '#334155'}
                />
                <Text
                  className={`ml-2 text-sm font-extrabold ${
                    accountType === 'joint' ? 'text-white' : 'text-slate-700'
                  }`}
                >
                  Joint Account
                </Text>
              </Pressable>
            </View>

            {/* Primary Holder Fields */}
            <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
              Primary Name *
            </Text>
            <TextInput
              value={primaryName}
              onChangeText={setPrimaryName}
              placeholder="e.g. Mahesh Kumar Sahu"
              placeholderTextColor="#94A3B8"
              className="mb-3 min-h-[50px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-base font-semibold text-slate-900"
            />

            <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
              Primary Phone Number *
            </Text>
            <TextInput
              value={primaryPhone}
              onChangeText={setPrimaryPhone}
              keyboardType="phone-pad"
              placeholder="e.g. 9826112233"
              placeholderTextColor="#94A3B8"
              className="mb-3 min-h-[50px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-base font-semibold text-slate-900"
            />

            <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
              Email (Optional — for Farmer Login)
            </Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="farmer@example.com"
              placeholderTextColor="#94A3B8"
              className="mb-4 min-h-[50px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-base font-semibold text-slate-900"
            />

            {/* Dynamic Joint Holders */}
            {accountType === 'joint' && (
              <View className="mb-4 rounded-2xl border border-emerald-300 bg-emerald-50/70 p-3.5">
                <View className="mb-2.5 flex-row items-center justify-between">
                  <View className="flex-1 pr-2">
                    <Text className="text-sm font-black text-emerald-950">
                      Joint Account Holders
                    </Text>
                    <Text className="text-xs font-medium text-emerald-800">
                      Any joint holder phone number can log into the shared Farmer Portal.
                    </Text>
                  </View>
                  <Pressable
                    onPress={addJointHolderRow}
                    className="min-h-[40px] flex-row items-center rounded-xl bg-emerald-900 px-3"
                  >
                    <Plus size={15} color="#FFFFFF" />
                    <Text className="ml-1 text-xs font-extrabold text-white">
                      Add Joint Holder
                    </Text>
                  </Pressable>
                </View>

                {jointHolders.map((holder, index) => (
                  <View
                    key={index}
                    className="mb-2.5 rounded-xl border border-emerald-200 bg-white p-3"
                  >
                    <View className="mb-2 flex-row items-center justify-between">
                      <Text className="text-xs font-extrabold uppercase text-slate-600">
                        Joint Holder #{index + 2}
                      </Text>
                      <Pressable
                        onPress={() => removeJointHolder(index)}
                        className="flex-row items-center rounded-lg bg-red-50 px-2 py-1"
                      >
                        <Trash2 size={14} color="#991B1B" />
                        <Text className="ml-1 text-xs font-bold text-red-800">Remove</Text>
                      </Pressable>
                    </View>
                    <TextInput
                      value={holder.name}
                      onChangeText={(val) => updateJointHolder(index, 'name', val)}
                      placeholder="Joint Holder Name"
                      placeholderTextColor="#94A3B8"
                      className="mb-2 min-h-[46px] rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-900"
                    />
                    <TextInput
                      value={holder.phone}
                      onChangeText={(val) => updateJointHolder(index, 'phone', val)}
                      keyboardType="phone-pad"
                      placeholder="Joint Holder Phone Number"
                      placeholderTextColor="#94A3B8"
                      className="min-h-[46px] rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-900"
                    />
                  </View>
                ))}
              </View>
            )}

            {/* Full Address */}
            <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
              Full Address (Village / Landmark) *
            </Text>
            <TextInput
              value={address}
              onChangeText={setAddress}
              multiline
              numberOfLines={3}
              placeholder="Village, Post, Landmark, Block/District"
              placeholderTextColor="#94A3B8"
              className="mb-3 min-h-[82px] rounded-xl border border-slate-300 bg-slate-50 p-3.5 text-base font-medium text-slate-900"
              textAlignVertical="top"
            />

            {/* Notes */}
            <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
              Notes (Optional)
            </Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Crop details, land acreage, remarks..."
              placeholderTextColor="#94A3B8"
              className="mb-5 min-h-[50px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-base font-medium text-slate-900"
            />

            <Pressable
              disabled={saving}
              onPress={handleSave}
              className="min-h-[54px] flex-row items-center justify-center rounded-xl bg-emerald-900 px-4"
            >
              <Save size={19} color="#FFFFFF" />
              <Text className="ml-2 text-base font-extrabold text-white">
                {saving
                  ? 'Saving...'
                  : existing
                  ? 'Update Farmer Account'
                  : 'Save Farmer Account'}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
