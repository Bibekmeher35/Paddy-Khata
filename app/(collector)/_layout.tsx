import { Tabs, usePathname, useRouter } from 'expo-router';
import {
  FileSpreadsheet,
  Home,
  LogOut,
  Scale,
  Settings,
  Sprout,
  Users,
  Wallet,
} from 'lucide-react-native';
import React from 'react';
import { Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SyncStatusBanner } from '../../src/components/SyncStatusBanner';
import { useAuth } from '../../src/context/AuthContext';
import { useData } from '../../src/context/DataContext';

const SIDEBAR_ITEMS = [
  { label: 'Dashboard', href: '/(collector)', match: '/(collector)', icon: Home },
  { label: 'Rice Weigh-In', href: '/(collector)/weigh-in', match: '/weigh-in', icon: Scale },
  { label: 'Farmers (Khata)', href: '/(collector)/farmers', match: '/farmers', icon: Users },
  { label: 'Advances & Cash', href: '/(collector)/advances', match: '/advances', icon: Wallet },
  { label: 'Reports & Export', href: '/(collector)/reports', match: '/reports', icon: FileSpreadsheet },
  { label: 'Business Settings', href: '/(collector)/settings', match: '/settings', icon: Settings },
] as const;

export default function CollectorLayout() {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width >= 860;
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuth();
  const { settings } = useData();

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="flex-1 flex-row">
        {isDesktop && (
          <View className="w-64 border-r border-slate-200 bg-white p-4 justify-between">
            <View>
              <View className="mb-5 flex-row items-center">
                <View className="mr-2.5 h-10 w-10 items-center justify-center rounded-xl bg-emerald-900">
                  <Sprout size={22} color="#FFFFFF" />
                </View>
                <View className="flex-1">
                  <Text className="text-base font-black text-slate-900" numberOfLines={1}>
                    {settings.business_name}
                  </Text>
                  <Text className="text-xs font-semibold text-slate-500">Collector Admin</Text>
                </View>
              </View>

              <View className="mb-4">
                <SyncStatusBanner />
              </View>

              {SIDEBAR_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.match === '/(collector)'
                    ? pathname === '/' || pathname === '/(collector)'
                    : pathname.includes(item.match);
                return (
                  <Pressable
                    key={item.href}
                    onPress={() => router.push(item.href as never)}
                    className={`mb-1.5 min-h-[46px] flex-row items-center rounded-xl px-3 ${
                      active ? 'bg-emerald-900' : 'bg-transparent hover:bg-slate-100'
                    }`}
                  >
                    <Icon size={18} color={active ? '#FFFFFF' : '#334155'} />
                    <Text
                      className={`ml-3 text-sm font-extrabold ${
                        active ? 'text-white' : 'text-slate-700'
                      }`}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={logout}
              className="min-h-[46px] flex-row items-center justify-center rounded-xl border border-slate-300 bg-slate-50 px-3"
            >
              <LogOut size={17} color="#991B1B" />
              <Text className="ml-2 text-sm font-extrabold text-red-800">Sign Out</Text>
            </Pressable>
          </View>
        )}

        <View className="flex-1">
          <Tabs
            screenOptions={{
              headerShown: false,
              tabBarActiveTintColor: '#14532D',
              tabBarInactiveTintColor: '#64748B',
              tabBarLabelStyle: { fontSize: 11, fontWeight: '700', marginBottom: 4 },
              tabBarStyle: isDesktop
                ? { display: 'none' }
                : {
                    height: 66,
                    paddingTop: 6,
                    backgroundColor: '#FFFFFF',
                    borderTopColor: '#CBD5E1',
                    borderTopWidth: 1,
                  },
            }}
          >
            <Tabs.Screen
              name="index"
              options={{
                title: 'Home',
                tabBarIcon: ({ color, size }) => <Home size={size} color={color} />,
              }}
            />
            <Tabs.Screen
              name="weigh-in"
              options={{
                title: 'Weigh-In',
                tabBarIcon: ({ color, size }) => <Scale size={size} color={color} />,
              }}
            />
            <Tabs.Screen
              name="farmers/index"
              options={{
                title: 'Farmers',
                tabBarIcon: ({ color, size }) => <Users size={size} color={color} />,
              }}
            />
            <Tabs.Screen
              name="advances"
              options={{
                title: 'Advances',
                tabBarIcon: ({ color, size }) => <Wallet size={size} color={color} />,
              }}
            />
            <Tabs.Screen
              name="reports"
              options={{
                title: 'Reports',
                tabBarIcon: ({ color, size }) => <FileSpreadsheet size={size} color={color} />,
              }}
            />
            <Tabs.Screen
              name="farmers/form"
              options={{
                href: null,
              }}
            />
            <Tabs.Screen
              name="farmers/[id]"
              options={{
                href: null,
              }}
            />
            <Tabs.Screen
              name="settings"
              options={{
                href: null,
              }}
            />
          </Tabs>
        </View>
      </View>
    </SafeAreaView>
  );
}
