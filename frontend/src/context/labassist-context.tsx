import { createContext, PropsWithChildren, useContext, useMemo, useState } from 'react';

type AttendanceState = Record<string, 'Sudah masuk' | 'Selesai'>;

type LabAssistContextValue = {
  attendance: AttendanceState;
  completeAttendance: (scheduleId: string, isCheckOut: boolean) => void;
  evidencePhoto: string | null;
  setEvidencePhoto: (uri: string | null) => void;
};

const LabAssistContext = createContext<LabAssistContextValue | null>(null);

export function LabAssistProvider({ children }: PropsWithChildren) {
  const [attendance, setAttendance] = useState<AttendanceState>({ 'shift-pagi': 'Sudah masuk' });
  const [evidencePhoto, setEvidencePhoto] = useState<string | null>(null);

  const value = useMemo(
    () => ({
      attendance,
      evidencePhoto,
      setEvidencePhoto,
      completeAttendance: (scheduleId: string, isCheckOut: boolean) => {
        setAttendance((current) => ({
          ...current,
          [scheduleId]: isCheckOut ? 'Selesai' : 'Sudah masuk',
        }));
      },
    }),
    [attendance, evidencePhoto],
  );

  return <LabAssistContext.Provider value={value}>{children}</LabAssistContext.Provider>;
}

export function useLabAssist() {
  const context = useContext(LabAssistContext);
  if (!context) {
    throw new Error('useLabAssist must be used inside LabAssistProvider');
  }
  return context;
}
