import { createElement, useState, type ChangeEvent } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components/labassist-ui';
import { colors } from '@/constants/labassist';
import { formatTime, toDateKey } from '@/domain/labassist';

export type DateTimePickerModalProps = {
  visible: boolean;
  value: Date;
  mode: 'date' | 'time';
  onDismiss: () => void;
  onChange: (date: Date) => void;
};

export function DateTimePickerModal({
  visible,
  value,
  mode,
  onDismiss,
  onChange,
}: DateTimePickerModalProps) {
  if (!visible) return null;

  return (
    <PickerDialog
      key={`${mode}-${value.getTime()}`}
      value={value}
      mode={mode}
      onDismiss={onDismiss}
      onChange={onChange}
    />
  );
}

function PickerDialog({
  value,
  mode,
  onDismiss,
  onChange,
}: Omit<DateTimePickerModalProps, 'visible'>) {
  const [draft, setDraft] = useState(() =>
    mode === 'date' ? toDateKey(value) : formatTime(value),
  );

  const confirm = () => {
    if (mode === 'date') {
      const [year, month, day] = draft.split('-').map(Number);
      if (Number.isFinite(year) && Number.isFinite(month) && Number.isFinite(day)) {
        onChange(new Date(year, month - 1, day));
        return;
      }
    } else {
      const [hours, minutes] = draft.split(':').map(Number);
      if (Number.isFinite(hours) && Number.isFinite(minutes)) {
        const next = new Date(value);
        next.setHours(hours, minutes, 0, 0);
        onChange(next);
        return;
      }
    }
    onDismiss();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{mode === 'date' ? 'Pilih Tanggal' : 'Pilih Jam'}</Text>
          {createElement('input', {
            type: mode,
            value: draft,
            onChange: (event: ChangeEvent<HTMLInputElement>) => setDraft(event.target.value),
            style: {
              width: '100%',
              boxSizing: 'border-box',
              padding: '12px',
              fontSize: '16px',
              borderRadius: '10px',
              border: `1px solid ${colors.line}`,
              color: colors.ink,
              backgroundColor: '#FFFFFF',
            },
          })}
          <View style={styles.actions}>
            <AppButton compact variant="outline" title="Batal" onPress={onDismiss} />
            <AppButton compact title="Pilih" onPress={confirm} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(23, 36, 59, 0.45)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    gap: 14,
    padding: 18,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  title: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '800',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
});
