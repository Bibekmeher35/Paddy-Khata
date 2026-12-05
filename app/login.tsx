import { Lock, Phone, ShieldCheck, Sprout, Users } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../src/context/AuthContext';

export default function LoginScreen() {
  const {
    isSupabaseEnabled,
    loginCollectorWithSupabase,
    loginCollectorLocalMode,
    loginFarmerByContact,
  } = useAuth();

  const [roleTab, setRoleTab] = useState<'collector' | 'farmer'>('collector');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [farmerIdentifier, setFarmerIdentifier] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCollectorLogin = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await loginCollectorWithSupabase(email, password);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLocalMode = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await loginCollectorLocalMode();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start local mode.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFarmerLogin = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await loginFarmerByContact(farmerIdentifier);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Farmer lookup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-100">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: 'center',
            padding: 16,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="mx-auto w-full max-w-md rounded-3xl border border-slate-300 bg-white p-6 shadow-sm">
            {/* Brand Header */}
            <View className="mb-6 items-center">
              <View className="mb-3 h-16 w-16 items-center justify-center rounded-2xl bg-emerald-900">
                <Sprout size={34} color="#FFFFFF" />
              </View>
              <Text className="text-2xl font-black text-slate-900">Paddy Khata</Text>
              <Text className="mt-1 text-center text-sm font-semibold text-slate-600">
                Raw Rice Procurement, Advances & Settlement Ledger
              </Text>
              <View
                className={`mt-2.5 rounded-full border px-3 py-1 ${
                  isSupabaseEnabled
                    ? 'border-emerald-300 bg-emerald-50'
                    : 'border-amber-300 bg-amber-50'
                }`}
              >
                <Text
                  className={`text-[11px] font-extrabold ${
                    isSupabaseEnabled ? 'text-emerald-900' : 'text-amber-900'
                  }`}
                >
                  {isSupabaseEnabled
                    ? 'Cloud Database Ready (Supabase)'
                    : 'Local Mode Only (.env missing — restart Expo with --clear)'}
                </Text>
              </View>
            </View>

            {/* Role Tabs */}
            <View className="mb-5 flex-row rounded-2xl border border-slate-300 bg-slate-100 p-1">
              <Pressable
                onPress={() => {
                  setRoleTab('collector');
                  setErrorMsg(null);
                }}
                className={`min-h-[46px] flex-1 flex-row items-center justify-center rounded-xl ${
                  roleTab === 'collector' ? 'bg-emerald-900' : 'bg-transparent'
                }`}
              >
                <ShieldCheck
                  size={17}
                  color={roleTab === 'collector' ? '#FFFFFF' : '#334155'}
                />
                <Text
                  className={`ml-1.5 text-sm font-extrabold ${
                    roleTab === 'collector' ? 'text-white' : 'text-slate-700'
                  }`}
                >
                  Collector
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setRoleTab('farmer');
                  setErrorMsg(null);
                }}
                className={`min-h-[46px] flex-1 flex-row items-center justify-center rounded-xl ${
                  roleTab === 'farmer' ? 'bg-emerald-900' : 'bg-transparent'
                }`}
              >
                <Users
                  size={17}
                  color={roleTab === 'farmer' ? '#FFFFFF' : '#334155'}
                />
                <Text
                  className={`ml-1.5 text-sm font-extrabold ${
                    roleTab === 'farmer' ? 'text-white' : 'text-slate-700'
                  }`}
                >
                  Farmer Portal
                </Text>
              </Pressable>
            </View>

            {errorMsg ? (
              <View className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3">
                <Text className="text-sm font-bold text-red-900">{errorMsg}</Text>
              </View>
            ) : null}

            {roleTab === 'collector' ? (
              <View>
                <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
                  Collector Email
                </Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="collector@paddykhata.com"
                  placeholderTextColor="#94A3B8"
                  className="mb-3 min-h-[50px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-base font-semibold text-slate-900"
                />

                <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
                  Password
                </Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder="Enter password"
                  placeholderTextColor="#94A3B8"
                  className="mb-4 min-h-[50px] rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-base font-semibold text-slate-900"
                />

                <Pressable
                  disabled={submitting}
                  onPress={handleCollectorLogin}
                  className="min-h-[52px] flex-row items-center justify-center rounded-xl bg-emerald-900 px-4"
                >
                  {submitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <>
                      <Lock size={18} color="#FFFFFF" />
                      <Text className="ml-2 text-base font-extrabold text-white">
                        Sign In as Collector
                      </Text>
                    </>
                  )}
                </Pressable>

                <View className="my-4 flex-row items-center">
                  <View className="h-[1px] flex-1 bg-slate-200" />
                  <Text className="mx-3 text-xs font-bold uppercase text-slate-400">OR</Text>
                  <View className="h-[1px] flex-1 bg-slate-200" />
                </View>

                <Pressable
                  disabled={submitting}
                  onPress={handleLocalMode}
                  className="min-h-[50px] items-center justify-center rounded-xl border-2 border-emerald-800 bg-emerald-50 px-4"
                >
                  <Text className="text-sm font-extrabold text-emerald-950">
                    Open Offline / Local Ledger Mode
                  </Text>
                  <Text className="text-[11px] font-semibold text-emerald-800">
                    {isSupabaseEnabled
                      ? 'Works offline on device without cloud sign-in'
                      : 'Supabase .env not set — includes sample farm accounts'}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View>
                <View className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <Text className="text-xs font-bold leading-4 text-emerald-950">
                    Read-Only Farmer Portal: Enter your registered Phone Number or Email.
                    For Joint Accounts, any registered joint holder&apos;s phone number works.
                  </Text>
                </View>

                <Text className="mb-1 text-xs font-extrabold uppercase text-slate-600">
                  Phone Number or Email
                </Text>
                <View className="mb-4 flex-row items-center rounded-xl border border-slate-300 bg-slate-50 px-3">
                  <Phone size={18} color="#475569" />
                  <TextInput
                    value={farmerIdentifier}
                    onChangeText={setFarmerIdentifier}
                    autoCapitalize="none"
                    keyboardType="default"
                    placeholder="e.g. 9876543210 or email"
                    placeholderTextColor="#94A3B8"
                    className="min-h-[52px] flex-1 px-3 text-base font-bold text-slate-900"
                  />
                </View>

                <Pressable
                  disabled={submitting}
                  onPress={handleFarmerLogin}
                  className="min-h-[52px] flex-row items-center justify-center rounded-xl bg-emerald-900 px-4"
                >
                  {submitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text className="text-base font-extrabold text-white">
                      View My Khata Ledger
                    </Text>
                  )}
                </Pressable>

                {!isSupabaseEnabled && (
                  <View className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <Text className="mb-2 text-xs font-extrabold uppercase text-slate-500">
                      Demo Farmer Quick Fill
                    </Text>
                    <View className="flex-row flex-wrap gap-2">
                      {[
                        { label: 'Rameshwar (9876543210)', val: '9876543210' },
                        { label: 'Suresh Joint (9826112244)', val: '9826112244' },
                        { label: 'Kamla Devi (9755001122)', val: '9755001122' },
                      ].map((demo) => (
                        <Pressable
                          key={demo.val}
                          onPress={() => setFarmerIdentifier(demo.val)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                        >
                          <Text className="text-xs font-bold text-slate-800">{demo.label}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                )}
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
