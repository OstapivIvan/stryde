import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet, Alert, ActivityIndicator, Pressable } from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChevronRight, Activity, Lightbulb } from 'lucide-react-native';
import { profileApi, authApi } from '../../src/services/api';
import { useAuth } from '../../src/hooks/useAuth';
import { Card } from '../../src/components/Card';
import { Input } from '../../src/components/Input';
import { Button } from '../../src/components/Button';
import { useTheme } from '../../src/hooks/useTheme';

export default function ProfileScreen() {
  const { logout } = useAuth();
  const router = useRouter();
  const { colors, isDark, toggle } = useTheme();
  const styles = useMemo(() => StyleSheet.create({
    root:           { flex: 1, backgroundColor: colors.background },
    container:      { padding: 16, paddingBottom: 40 },
    center:         { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
    heading:        { fontSize: 26, fontWeight: '700', color: colors.textPrimary, marginBottom: 16 },
    section:        { marginBottom: 16 },
    sectionTitle:   { fontSize: 15, fontWeight: '600', color: colors.textSecondary, marginBottom: 14 },
    deviceRow:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    deviceName:     { color: colors.textPrimary, fontSize: 15 },
    connectedBadge: { backgroundColor: colors.success + '33', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4 },
    connectedText:  { color: colors.success, fontWeight: '600', fontSize: 12 },
    themeRow:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderTopWidth: 1, borderTopColor: colors.border, marginTop: 8 },
    themeLabel:     { color: colors.textPrimary, fontSize: 15 },
    themeValue:     { color: colors.textSecondary, fontSize: 13 },
    navRow:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13 },
    navRowBorder:   { borderBottomWidth: 1, borderBottomColor: colors.border },
    navRowLeft:     { flexDirection: 'row', alignItems: 'center', gap: 10 },
    navRowLabel:    { color: colors.textPrimary, fontSize: 15 },
    navRowSub:      { color: colors.textSecondary, fontSize: 12, marginTop: 1 },
  }), [colors]);
  const qc = useQueryClient();

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile'],
    queryFn: () => profileApi.get(),
  });

  const [displayName, setDisplayName] = useState('');
  const [hrRest, setHrRest] = useState('');
  const [hrMax, setHrMax] = useState('');
  const [weight, setWeight] = useState('');
  const [height, setHeight] = useState('');

  useEffect(() => {
    if (profile) {
      if (profile.displayName) setDisplayName(profile.displayName);
      setHrRest(String(profile.restingHeartRate));
      setHrMax(String(profile.maxHeartRate));
      setWeight(profile.weightKg != null ? String(profile.weightKg) : '');
      setHeight(profile.heightCm != null ? String(profile.heightCm) : '');
    }
  }, [profile]);

  const mutation = useMutation({
    mutationFn: async () => {
      await profileApi.upsert({
        restingHeartRate: parseInt(hrRest),
        maxHeartRate: parseInt(hrMax),
        weightKg: weight ? parseFloat(weight) : undefined,
        heightCm: height ? parseFloat(height) : undefined,
      });
      if (displayName.trim()) {
        await authApi.setupProfile(displayName.trim());
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profile'] });
      Alert.alert('Saved', 'Profile updated successfully');
    },
    onError: () => Alert.alert('Error', 'Failed to save profile'),
  });

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.container}>
      <Text style={styles.heading}>Profile</Text>

      {/* My Activities + Plans */}
      <Card style={styles.section}>
        <Pressable
          style={[styles.navRow, styles.navRowBorder]}
          onPress={() => router.push('/(tabs)/sessions')}
        >
          <View style={styles.navRowLeft}>
            <Activity size={20} strokeWidth={1.8} color={colors.primary} />
            <View>
              <Text style={styles.navRowLabel}>My Activities</Text>
              <Text style={styles.navRowSub}>View, edit and delete sessions</Text>
            </View>
          </View>
          <ChevronRight size={18} strokeWidth={1.8} color={colors.textMuted} />
        </Pressable>
        <Pressable
          style={styles.navRow}
          onPress={() => router.push('/(tabs)/recommendations')}
        >
          <View style={styles.navRowLeft}>
            <Lightbulb size={20} strokeWidth={1.8} color={colors.primary} />
            <View>
              <Text style={styles.navRowLabel}>Recommendations</Text>
              <Text style={styles.navRowSub}>AI-powered workout suggestions</Text>
            </View>
          </View>
          <ChevronRight size={18} strokeWidth={1.8} color={colors.textMuted} />
        </Pressable>
      </Card>

      <Card style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        <Input
          label="Display Name"
          value={displayName}
          onChangeText={setDisplayName}
          autoCapitalize="words"
          placeholder="Your public name"
        />
        <Button
          title="Update Name"
          onPress={() => authApi.setupProfile(displayName.trim())
            .then(() => Alert.alert('Saved', 'Display name updated'))
            .catch(() => Alert.alert('Error', 'Failed to update name'))}
          variant="ghost"
          style={{ marginTop: 4 }}
        />
      </Card>

      <Card style={styles.section}>
        <Text style={styles.sectionTitle}>Biometric Data</Text>
        <Input
          label="Resting Heart Rate (bpm)"
          value={hrRest}
          onChangeText={setHrRest}
          keyboardType="numeric"
          placeholder="e.g. 60"
        />
        <Input
          label="Max Heart Rate (bpm)"
          value={hrMax}
          onChangeText={setHrMax}
          keyboardType="numeric"
          placeholder="e.g. 185"
        />
        <Input
          label="Weight (kg)"
          value={weight}
          onChangeText={setWeight}
          keyboardType="decimal-pad"
          placeholder="e.g. 75"
        />
        <Input
          label="Height (cm)"
          value={height}
          onChangeText={setHeight}
          keyboardType="decimal-pad"
          placeholder="e.g. 178"
        />
        <Button
          title="Save Profile"
          onPress={() => mutation.mutate()}
          loading={mutation.isPending}
          style={{ marginTop: 4 }}
        />
      </Card>

      {profile?.hasGarminConnected && (
        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>Connected Devices</Text>
          <View style={styles.deviceRow}>
            <Text style={styles.deviceName}>Garmin</Text>
            <View style={styles.connectedBadge}>
              <Text style={styles.connectedText}>Connected</Text>
            </View>
          </View>
        </Card>
      )}

      {/* Theme toggle */}
      <Card style={styles.section}>
        <Text style={styles.sectionTitle}>Appearance</Text>
        <Pressable style={styles.themeRow} onPress={toggle}>
          <Text style={styles.themeLabel}>Theme</Text>
          <Text style={styles.themeValue}>{isDark ? '🌙 Dark' : '☀️ Light'}</Text>
        </Pressable>
      </Card>

      <Button
        title="Sign Out"
        onPress={logout}
        variant="ghost"
        style={{ marginTop: 24 }}
      />
    </ScrollView>
  );
}

// Styles are defined inside the component via useMemo (see below)
