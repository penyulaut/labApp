import { DateTimePicker } from '@expo/ui/community/datetime-picker';

import { colors } from '@/constants/labassist';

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
    <DateTimePicker
      value={value}
      mode={mode}
      is24Hour
      presentation="dialog"
      accentColor={colors.green}
      positiveButton={{ label: 'Pilih' }}
      negativeButton={{ label: 'Batal' }}
      onDismiss={onDismiss}
      onValueChange={(_event, selected) => {
        onChange(selected);
      }}
    />
  );
}
