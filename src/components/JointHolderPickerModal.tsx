import { MessageCircle, MessageSquare, Users, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Farmer } from '../types';
import { FarmerContactOption, getFarmerAllContacts } from '../utils/phone';

interface JointHolderPickerModalProps {
  visible: boolean;
  farmer: Farmer | null;
  title?: string;
  onSelectChannel: (contact: FarmerContactOption, channel: 'whatsapp' | 'sms') => void;
  onClose: () => void;
}

export function JointHolderPickerModal({
  visible,
  farmer,
  title = 'Send Statement / Receipt',
  onSelectChannel,
  onClose,
}: JointHolderPickerModalProps) {
  const contacts = farmer ? getFarmerAllContacts(farmer) : [];
  const [selectedContact, setSelectedContact] = useState<FarmerContactOption | null>(null);

  useEffect(() => {
    if (farmer) {
      const list = getFarmerAllContacts(farmer);
      setSelectedContact(list[0] ?? null);
    } else {
      setSelectedContact(null);
    }
  }, [farmer, visible]);

  if (!farmer) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center bg-black/55 p-4">
        <View className="w-full max-w-md rounded-2xl bg-white p-5">
          <View className="mb-3 flex-row items-center justify-between">
            <View className="flex-row items-center">
              <Users size={20} color="#14532D" />
              <Text className="ml-2 text-lg font-extrabold text-slate-900">{title}</Text>
            </View>
            <Pressable
              onPress={onClose}
              className="h-9 w-9 items-center justify-center rounded-full bg-slate-100"
            >
              <X size={18} color="#0F172A" />
            </Pressable>
          </View>

          <Text className="mb-3 text-sm font-medium text-slate-600">
            {farmer.account_type === 'joint'
              ? 'This is a Joint Account. Choose which holder phone number to message:'
              : 'Choose how to send the pre-filled message to this farmer:'}
          </Text>

          <ScrollView className="max-h-60 mb-4">
            {contacts.map((c, idx) => {
              const isSelected = selectedContact?.phone === c.phone && selectedContact?.name === c.name;
              return (
                <Pressable
                  key={`${c.phone}-${idx}`}
                  onPress={() => setSelectedContact(c)}
                  className={`mb-2 min-h-[54px] flex-row items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                    isSelected
                      ? 'border-emerald-700 bg-emerald-50'
                      : 'border-slate-300 bg-slate-50'
                  }`}
                >
                  <View className="flex-1">
                    <Text className="text-xs font-bold uppercase text-slate-500">
                      {c.label}
                    </Text>
                    <Text className="text-base font-extrabold text-slate-900">{c.name}</Text>
                    <Text className="text-sm font-semibold text-emerald-900">{c.phone}</Text>
                  </View>
                  <View
                    className={`h-5 w-5 rounded-full border-2 ${
                      isSelected ? 'border-emerald-700 bg-emerald-700' : 'border-slate-400'
                    }`}
                  />
                </Pressable>
              );
            })}
          </ScrollView>

          <View className="flex-row gap-3">
            <Pressable
              disabled={!selectedContact}
              onPress={() => {
                if (selectedContact) {
                  onSelectChannel(selectedContact, 'whatsapp');
                }
              }}
              className="min-h-[50px] flex-1 flex-row items-center justify-center rounded-xl bg-emerald-800 px-3"
            >
              <MessageCircle size={18} color="#FFFFFF" />
              <Text className="ml-2 text-sm font-extrabold text-white">WhatsApp</Text>
            </Pressable>

            <Pressable
              disabled={!selectedContact}
              onPress={() => {
                if (selectedContact) {
                  onSelectChannel(selectedContact, 'sms');
                }
              }}
              className="min-h-[50px] flex-1 flex-row items-center justify-center rounded-xl border border-slate-700 bg-slate-800 px-3"
            >
              <MessageSquare size={18} color="#FFFFFF" />
              <Text className="ml-2 text-sm font-extrabold text-white">SMS</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
