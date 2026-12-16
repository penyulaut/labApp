import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ApiError } from '@/api/client';
import { adminApi } from '@/api/endpoints';
import type { PermissionKey, RolePreset, User } from '@/api/types';
import { AppButton, Divider } from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';
import {
  ALL_PERMISSIONS,
  getUserPermissions,
  PERMISSION_DEFINITIONS,
  ROLE_PRESET_DEFINITIONS,
} from '@/domain/permissions';
import { showAlert } from '@/utils/alert';

export function RolePermissionModal({
  target,
  onClose,
  onSaved,
}: {
  target: User | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  return (
    <Modal visible={Boolean(target)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropTap} onPress={onClose} />
        {target ? (
          <RolePermissionModalBody
            key={target.id}
            target={target}
            onClose={onClose}
            onSaved={onSaved}
          />
        ) : null}
      </View>
    </Modal>
  );
}

function getInitialPreset(user: User): Exclude<RolePreset, 'superadmin'> {
  if (
    user.rolePreset &&
    user.rolePreset !== 'superadmin' &&
    ROLE_PRESET_DEFINITIONS.some((item) => item.preset === user.rolePreset)
  ) {
    return user.rolePreset;
  }
  return user.role === 'admin' ? 'ketua' : 'aslab';
}

function RolePermissionModalBody({
  target,
  onClose,
  onSaved,
}: {
  target: User;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const [rolePreset, setRolePreset] = useState<Exclude<RolePreset, 'superadmin'>>(() =>
    getInitialPreset(target),
  );
  const [selectedPermissions, setSelectedPermissions] = useState<PermissionKey[]>(() =>
    getUserPermissions(target),
  );
  const [saving, setSaving] = useState(false);

  const selectPreset = (preset: Exclude<RolePreset, 'superadmin'>) => {
    setRolePreset(preset);
    if (preset === 'custom') {
      if (selectedPermissions.length === 0) {
        setSelectedPermissions(['manage_schedules']);
      }
      return;
    }
    const def = ROLE_PRESET_DEFINITIONS.find((item) => item.preset === preset);
    setSelectedPermissions(def ? [...def.permissions] : []);
  };

  const togglePermission = (perm: PermissionKey) => {
    const exists = selectedPermissions.includes(perm);
    const next = exists
      ? selectedPermissions.filter((item) => item !== perm)
      : ALL_PERMISSIONS.filter((item) => item === perm || selectedPermissions.includes(item));
    setSelectedPermissions(next);
    setRolePreset(next.length === 0 ? 'aslab' : 'custom');
  };

  const activePresetInfo = ROLE_PRESET_DEFINITIONS.find((item) => item.preset === rolePreset);

  const handleSave = async () => {
    const payloadPreset =
      rolePreset === 'custom' && selectedPermissions.length === 0 ? 'aslab' : rolePreset;
    setSaving(true);
    try {
      await adminApi.updateUserRole(target.id, {
        rolePreset: payloadPreset,
        permissions: selectedPermissions,
      });
      await onSaved();
      onClose();
      showAlert('Hak akses diperbarui', `Peran ${target.name} berhasil disimpan.`);
    } catch (err) {
      showAlert(
        'Gagal menyimpan hak akses',
        err instanceof ApiError ? err.message : 'Terjadi kesalahan.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleCopy}>
          <Text style={styles.title}>Atur Role & Hak Akses</Text>
          <Text style={styles.subtitle}>
            {target.name} · NIM {target.nim}
          </Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeBtn}>
          <Text style={styles.closeBtnText}>✕</Text>
        </Pressable>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Template Peran</Text>
          <View style={styles.presetGrid}>
            {ROLE_PRESET_DEFINITIONS.map((item) => {
              const active = rolePreset === item.preset;
              return (
                <Pressable
                  key={item.preset}
                  accessibilityRole="button"
                  onPress={() => selectPreset(item.preset)}
                  style={[styles.presetChip, active && styles.presetChipActive]}>
                  <Text style={[styles.presetChipText, active && styles.presetChipTextActive]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {activePresetInfo ? (
            <Text style={styles.presetSummary}>{activePresetInfo.summary}</Text>
          ) : null}
        </View>

        <Divider />

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>
            Hak Akses Modular ({selectedPermissions.length}/{ALL_PERMISSIONS.length})
          </Text>
          {PERMISSION_DEFINITIONS.map((perm) => {
            const checked = selectedPermissions.includes(perm.key);
            return (
              <Pressable
                key={perm.key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                onPress={() => togglePermission(perm.key)}
                style={[styles.permRow, checked && styles.permRowChecked]}>
                <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                  {checked ? <Text style={styles.checkmark}>✓</Text> : null}
                </View>
                <View style={styles.permCopy}>
                  <Text style={styles.permTitle}>{perm.label}</Text>
                  <Text style={styles.permDesc}>{perm.description}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <Divider />
      <View style={styles.footer}>
        <AppButton compact variant="outline" title="Batal" disabled={saving} onPress={onClose} />
        <AppButton
          compact
          title={saving ? 'Menyimpan...' : 'Simpan Hak Akses'}
          disabled={saving}
          onPress={() => void handleSave()}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  backdropTap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 15,
    paddingBottom: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  titleCopy: { flex: 1, gap: 3 },
  title: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 12 },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F6FA',
  },
  closeBtnText: { color: colors.muted, fontSize: 13, fontWeight: '800' },
  scroll: { flexShrink: 1 },
  body: { padding: 16, gap: 14 },
  section: { gap: 9 },
  sectionLabel: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  presetChipActive: {
    borderColor: colors.green,
    backgroundColor: colors.greenSoft,
  },
  presetChipText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  presetChipTextActive: { color: colors.greenDark },
  presetSummary: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  permRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#FAFBFD',
  },
  permRowChecked: {
    borderColor: '#CBE6D8',
    backgroundColor: '#F4FAF7',
  },
  checkbox: {
    width: 20,
    height: 20,
    marginTop: 1,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.softMuted,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    borderColor: colors.green,
    backgroundColor: colors.green,
  },
  checkmark: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  permCopy: { flex: 1, gap: 2 },
  permTitle: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  permDesc: { color: colors.muted, fontSize: 11, lineHeight: 15 },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FAFBFD',
  },
});
