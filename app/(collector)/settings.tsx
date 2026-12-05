import { LogOut, Save } from 'lucide-react-native';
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
import { ScreenHeader } from '../../src/components/ScreenHeader';
import { useAuth } from '../../src/context/AuthContext';
import { useData } from '../../src/context/DataContext';

export default function BusinessSettingsScreen() {
  const { logout, session } = useAuth();
  const { settings, saveBusinessSettings } = useData();

  const [businessName, setBusinessName] = useState(settings.business_name);
  const [collectorName, setCollectorName] = useState(settings.collector_name);
  const [collectorPhone, setCollectorPhone] = useState(settings.collector_phone);
  const [businessAddress, setBusinessAddress] = useState(settings.business_address);
  const [currencySymbol, setCurrencySymbol] = useState(settings.currency_symbol);
  const [defaultTare, setDefaultTare] = useState(String(settings.default_tare_weight_kg));
  const [defaultRate, setDefaultRate] = useState(String(settings.default_rate_per_kg));
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setBusinessName(settings.business_name);
    setCollectorName(settings.collector_name);
    setCollectorPhone(settings.collector_phone);
    setBusinessAddress(settings.business_address);
    setCurrencySymbol(settings.currency_symbol);
    setDefaultTare(String(settings.default_tare_weight_kg));
    setDefaultRate(String(settings.default_rate_per_kg));
  }, [settings]);

  const handleSave = async () => {
    setStatusMsg(null);
    if (!businessName.trim()) {
      setStatusMsg('Business Name cannot be empty.');
      return;
    }
    const tare = Math.max(0, parseFloat(defaultTare) || 0);
    const rate = Math.max(0, parseFloat(defaultRate) || 0);

    setSaving(true);
    try {
      await saveBusinessSettings({
        business_name: businessName.trim(),
        collector_name: collectorName.trim() || 'Collector',
        collector_phone: collectorPhone.trim(),
        business_address: businessAddress.trim(),
        currency_symbol: currencySymbol.trim() || '₹',
        default_tare_weight_kg: tare,
        default_rate_per_kg: rate,
      });
      setStatusMsg('Business settings saved and synced.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to update settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View className="flex-1 bg-slate-50">
      <ScreenHeader
        title="Business Settings"
        subtitle="Configure defaults for slips, weigh-ins & PDFs"
        showBack
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
          <View className="mx-auto w-full max-w-2xl rounded-2xl border border-slate-300 bg-white p-5">
            {statusMsg && (
              <View className="mb-4 rounded-xl border border-emerald-300 bg-emerald-50 p-3">
                <Text className="text-xs font-extrabold text-emerald-950">{statusMsg}</Text>
              </View>
            )}

            <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
              Business / Mandi Name
            </Text>
            <TextInput
              value={businessName}
              onChangeText={setBusinessName}
              className="mb-3 min-h-[48px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-base font-bold text-slate-900"
            />

            <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
              Collector Name
            </Text>
            <TextInput
              value={collectorName}
              onChangeText={setCollectorName}
              className="mb-3 min-h-[48px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-base font-bold text-slate-900"
            />

            <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
              Collector Phone
            </Text>
            <TextInput
              value={collectorPhone}
              onChangeText={setCollectorPhone}
              keyboardType="phone-pad"
              className="mb-3 min-h-[48px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-base font-bold text-slate-900"
            />

            <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
              Business Address
            </Text>
            <TextInput
              value={businessAddress}
              onChangeText={setBusinessAddress}
              multiline
              numberOfLines={2}
              className="mb-3 min-h-[68px] rounded-xl border border-slate-300 bg-slate-50 p-3.5 text-sm font-semibold text-slate-900"
              textAlignVertical="top"
            />

            <View className="mb-4 flex-row gap-3">
              <View className="flex-1">
                <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
                  Currency
                </Text>
                <TextInput
                  value={currencySymbol}
                  onChangeText={setCurrencySymbol}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-center text-base font-black text-slate-900"
                />
              </View>
              <View className="flex-1">
                <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
                  Default Tare (kg)
                </Text>
                <TextInput
                  value={defaultTare}
                  onChangeText={setDefaultTare}
                  keyboardType="decimal-pad"
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-center text-base font-black text-slate-900"
                />
              </View>
              <View className="flex-1">
                <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
                  Default Rate/kg
                </Text>
                <TextInput
                  value={defaultRate}
                  onChangeText={setDefaultRate}
                  keyboardType="decimal-pad"
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-center text-base font-black text-slate-900"
                />
              </View>
            </View>

            <Pressable
              disabled={saving}
              onPress={handleSave}
              className="mb-5 min-h-[52px] flex-row items-center justify-center rounded-xl bg-emerald-900 px-4"
            >
              <Save size={18} color="#FFFFFF" />
              <Text className="ml-2 text-sm font-black text-white">
                {saving ? 'Saving...' : 'Save Business Settings'}
              </Text>
            </Pressable>

            <View className="border-t border-slate-200 pt-4">
              <Text className="mb-2 text-xs font-bold text-slate-500">
                Session Mode: {session?.mode === 'supabase' ? 'Supabase Live Cloud' : 'Local / Offline Mode'}
              </Text>
              <Pressable
                onPress={logout}
                className="min-h-[48px] flex-row items-center justify-center rounded-xl border border-red-300 bg-red-50 px-4"
              >
                <LogOut size={17} color="#991B1B" />
                <Text className="ml-2 text-sm font-extrabold text-red-900">Sign Out</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
