import { createContext, PropsWithChildren, useContext, useMemo, useState } from 'react';

import type { PicketCheckOutReport } from '@/domain/labassist';

type AttendanceState = Record<string, 'Sudah masuk' | 'Selesai'>;

type LabAssistContextValue = {
  attendance: AttendanceState;
  picketCheckOutReports: Record<string, PicketCheckOutReport>;
  completeAttendance: (
    scheduleId: string,
    isCheckOut: boolean,
    picketReport?: PicketCheckOutReport,
  ) => void;
  evidencePhoto: string | null;
  setEvidencePhoto: (uri: string | null) => void;
};

const LabAssistContext = createContext<LabAssistContextValue | null>(null);

export function LabAssistProvider({ children }: PropsWithChildren) {
  const [attendance, setAttendance] = useState<AttendanceState>({ 'piket-senin': 'Sudah masuk' });
  const [picketCheckOutReports, setPicketCheckOutReports] = useState<
    Record<string, PicketCheckOutReport>
  >({});
  const [evidencePhoto, setEvidencePhoto] = useState<string | null>(null);

  const value = useMemo(
    () => ({
      attendance,
      picketCheckOutReports,
      evidencePhoto,
      setEvidencePhoto,
      completeAttendance: (
        scheduleId: string,
        isCheckOut: boolean,
        picketReport?: PicketCheckOutReport,
      ) => {
        setAttendance((current) => ({
          ...current,
          [scheduleId]: isCheckOut ? 'Selesai' : 'Sudah masuk',
        }));
        if (isCheckOut && picketReport) {
          setPicketCheckOutReports((current) => ({
            ...current,
            [scheduleId]: picketReport,
          }));
        }
      },
    }),
    [attendance, evidencePhoto, picketCheckOutReports],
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
