import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiError } from '@/api/client';
import { scheduleApi } from '@/api/endpoints';
import {
  formatScheduleStatus,
  type ApiSchedule,
  type CalendarDay,
  type CalendarResponse,
} from '@/api/types';
import {
  AppButton,
  ChoiceChips,
  Page,
  Panel,
  ScreenHeading,
  StatusPill,
} from '@/components/labassist-ui';
import {
  DayAssignmentModal,
  getUserBadgeColors,
  HolidayModal,
  MiniAvatar,
  WeeklyTemplateModal,
} from '@/components/schedule-calendar-modals';
import { colors, type ScheduleKind } from '@/constants/labassist';
import { useLabAssist } from '@/context/labassist-context';
import {
  formatScheduleDate,
  getScheduleDateBadge,
  getScheduleWeekday,
  sortSchedulesByCompletion,
  toDateKey,
} from '@/domain/labassist';
import { hasPermission } from '@/domain/permissions';

const TEACHING_DAYS = ['Semua', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const GRID_WEEKDAYS = ['SEN', 'SEL', 'RAB', 'KAM', 'JUM'];
const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function shiftMonth(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthHeading(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  const name = MONTH_NAMES[(m || 1) - 1] || monthStr;
  return `${name} ${y}`;
}

export default function ScheduleScreen() {
  const router = useRouter();
  const { user, dataVersion, bumpDataVersion, setSelectedSchedule } = useLabAssist();
  const [kind, setKind] = useState<ScheduleKind>('Piket');
  const [teachingDay, setTeachingDay] = useState('Semua');
  const [selectedMonth, setSelectedMonth] = useState(() => toDateKey(new Date()).slice(0, 7));
  const [items, setItems] = useState<ApiSchedule[]>([]);
  const [calendar, setCalendar] = useState<CalendarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [selectedDay, setSelectedDay] = useState<CalendarDay | null>(null);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [holidayModalOpen, setHolidayModalOpen] = useState(false);
  const [filterUserId, setFilterUserId] = useState<number | null>(null);

  const loadScheduleData = useCallback(
    async (isRefresh = false, silent = false, monthOverride?: string) => {
      const targetMonth = monthOverride ?? selectedMonth;
      if (isRefresh) {
        setRefreshing(true);
      } else if (!silent) {
        setLoading(true);
      }
      if (!silent) {
        setError('');
      }
      try {
        const [scheduleList, calendarData] = await Promise.all([
          scheduleApi.list(),
          scheduleApi.getCalendar(targetMonth),
        ]);
        setItems(scheduleList);
        setCalendar(calendarData);
      } catch (err) {
        if (!silent) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat jadwal.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedMonth],
  );

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void loadScheduleData(false);
    }, [loadScheduleData, user]),
  );

  useEffect(() => {
    if (!user || dataVersion === 0) return;
    const timer = setTimeout(() => {
      void loadScheduleData(false, true);
    }, 0);
    return () => clearTimeout(timer);
  }, [dataVersion, loadScheduleData, user]);

  const changeMonth = (nextMonth: string) => {
    setSelectedMonth(nextMonth);
    void loadScheduleData(false, false, nextMonth);
  };

  const weeks = useMemo(() => {
    if (!calendar?.days?.length) return [];
    const chunked: CalendarDay[][] = [];
    for (let i = 0; i < calendar.days.length; i += 5) {
      chunked.push(calendar.days.slice(i, i + 5));
    }
    return chunked;
  }, [calendar]);

  const filterStaffName = useMemo(() => {
    if (!filterUserId || !calendar) return null;
    return (
      calendar.staffOptions.find((item) => item.id === filterUserId)?.name ||
      calendar.workload.staffStats.find((item) => item.userId === filterUserId)?.name ||
      null
    );
  }, [calendar, filterUserId]);

  const filteredTeaching = useMemo(() => {
    return sortSchedulesByCompletion(
      items.filter(
        (item) =>
          item.kind === 'teaching' &&
          (teachingDay === 'Semua' || getScheduleWeekday(item.date) === teachingDay),
      ),
    );
  }, [items, teachingDay]);

  const canManageSchedules = hasPermission(user, 'manage_schedules');

  const myPicketSchedules = useMemo(() => {
    const todayStr = calendar?.today || toDateKey(new Date());
    if (!user) return [];
    return sortSchedulesByCompletion(
      items.filter(
        (item) =>
          item.kind === 'picket' &&
          item.date >= todayStr &&
          (item.assistantIds.includes(user.id) || item.people.includes(user.name)),
      ),
    ).slice(0, 6);
  }, [calendar?.today, items, user]);

  const findOrBuildSchedule = (calDay: CalendarDay): ApiSchedule | null => {
    if (!calDay.scheduleId || !calDay.assignmentId) return null;
    const existing = items.find(
      (item) => item.kind === 'picket' && item.id === calDay.scheduleId,
    );
    if (existing) return existing;
    return {
      id: calDay.scheduleId,
      assignmentId: calDay.assignmentId,
      kind: 'picket',
      title: 'Piket Laboratorium',
      date: calDay.date,
      startTime: '07:30',
      endTime: '17:00',
      location: calDay.roomName,
      className: null,
      lecturer: null,
      semester: null,
      people: calDay.userName || '',
      assistantIds: calDay.userId ? [calDay.userId] : [],
      status: calDay.assignmentStatus || 'scheduled',
      sessionStatus: calDay.sessionStatus,
      arrivalStatus: calDay.arrivalStatus,
    };
  };

  const handleOpenAttendanceFromCalendar = (calDay: CalendarDay) => {
    const matched = findOrBuildSchedule(calDay);
    if (!matched) return;
    setSelectedSchedule(matched);
    router.push({
      pathname: '/attendance',
      params: { scheduleId: matched.id, kind: 'picket' },
    });
  };

  const handleOpenSwapFromCalendar = (calDay: CalendarDay) => {
    const matched = findOrBuildSchedule(calDay);
    if (!matched) return;
    setSelectedSchedule(matched);
    router.push({
      pathname: '/swap',
      params: { assignmentId: matched.assignmentId, kind: 'picket' },
    });
  };

  const currentMonthStr = calendar?.today?.slice(0, 7) || toDateKey(new Date()).slice(0, 7);
  const maxWorkloadShifts = useMemo(
    () => Math.max(1, ...(calendar?.workload.staffStats.map((stat) => stat.shiftCount) || [1])),
    [calendar?.workload.staffStats],
  );

  return (
    <Page refreshing={refreshing} onRefresh={() => void loadScheduleData(true)}>
      <ScreenHeading
        eyebrow="PERENCANAAN AKTIVITAS"
        title="Jadwal Saya"
        subtitle="Jadwal piket mingguan berulang dan jadwal praktikum dalam satu tempat."
      />

      <Panel style={styles.panel}>
        <ChoiceChips
          label="Jenis jadwal"
          options={['Piket', 'Mengajar']}
          selected={kind}
          onSelect={(value) => setKind(value as ScheduleKind)}
        />
        {kind === 'Mengajar' ? (
          <ChoiceChips
            label="Hari"
            options={TEACHING_DAYS}
            selected={teachingDay}
            onSelect={setTeachingDay}
          />
        ) : null}
      </Panel>

      {error ? (
        <Panel style={styles.errorPanel}>
          <Text style={styles.errorText}>{error}</Text>
          <AppButton compact variant="outline" title="Coba lagi" onPress={() => void loadScheduleData(false)} />
        </Panel>
      ) : null}

      {kind === 'Piket' ? (
        <>
          <Panel style={styles.calendarControlPanel}>
            <View style={styles.calendarTopRow}>
              <View style={styles.calendarHintCopy}>
                <Text style={styles.calendarHintTitle}>Kalender Piket Bulanan</Text>
                <Text style={styles.calendarHintSub}>
                  {canManageSchedules
                    ? 'Ketuk tanggal untuk tukar atau atur petugas hari itu.'
                    : 'Ketuk tanggal untuk melihat detail petugas piket.'}
                </Text>
              </View>
              <View style={styles.calendarButtonsRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setHolidayModalOpen(true)}
                  style={styles.templateButton}>
                  <Text style={styles.templateButtonIcon}>🏖️</Text>
                  <Text style={styles.templateButtonText}>Hari Libur</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setTemplateOpen(true)}
                  style={styles.templateButton}>
                  <Text style={styles.templateButtonIcon}>📅</Text>
                  <Text style={styles.templateButtonText}>Weekly Template</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.monthNavRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => changeMonth(shiftMonth(selectedMonth, -1))}
                style={styles.monthArrowBtn}>
                <Text style={styles.monthArrowText}>‹</Text>
              </Pressable>
              <View style={styles.monthCenter}>
                <Text style={styles.monthLabel}>{formatMonthHeading(selectedMonth)}</Text>
                {selectedMonth !== currentMonthStr ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => changeMonth(currentMonthStr)}
                    style={styles.todayChip}>
                    <Text style={styles.todayChipText}>Hari ini</Text>
                  </Pressable>
                ) : (
                  <View style={styles.todayChipMuted}>
                    <Text style={styles.todayChipMutedText}>Bulan ini</Text>
                  </View>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => changeMonth(shiftMonth(selectedMonth, 1))}
                style={styles.monthArrowBtn}>
                <Text style={styles.monthArrowText}>›</Text>
              </Pressable>
            </View>

            {filterStaffName ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setFilterUserId(null)}
                style={styles.filterBanner}>
                <Text style={styles.filterBannerText}>Filter aktif: {filterStaffName}</Text>
                <Text style={styles.filterClearText}>✕</Text>
              </Pressable>
            ) : null}
          </Panel>

          {loading && !calendar ? (
            <ActivityIndicator color={colors.green} style={styles.loader} />
          ) : calendar ? (
            <Panel style={styles.calendarGridPanel}>
              <View style={styles.weekdayHeaderRow}>
                {GRID_WEEKDAYS.map((label, idx) => (
                  <View
                    key={label}
                    style={[
                      styles.weekdayHeaderCell,
                      idx === GRID_WEEKDAYS.length - 1 && styles.cellNoRightBorder,
                    ]}>
                    <Text style={styles.weekdayHeaderText}>{label}</Text>
                  </View>
                ))}
              </View>

              {weeks.map((week, weekIdx) => (
                <View
                  key={week[0]?.date || weekIdx}
                  style={[
                    styles.weekRow,
                    weekIdx === weeks.length - 1 && styles.weekRowLast,
                  ]}>
                  {week.map((cell, dayIdx) => {
                    const palette = getUserBadgeColors(cell.userId);
                    const isMine = Boolean(user && cell.userId === user.id);
                    const isDimmed = Boolean(
                      filterUserId !== null && cell.userId !== filterUserId,
                    );
                    const firstName = cell.userName ? cell.userName.split(' ')[0] : null;
                    const completed =
                      cell.sessionStatus === 'completed' || cell.assignmentStatus === 'completed';
                    const checkedIn = cell.sessionStatus === 'in_progress';

                    return (
                        <Pressable
                        key={cell.date}
                        accessibilityRole="button"
                        onPress={() => setSelectedDay(cell)}
                        style={({ pressed }) => [
                          styles.dayCell,
                          !cell.inMonth && styles.dayCellOutMonth,
                          cell.isHoliday && !cell.userId && styles.dayCellHoliday,
                          cell.isToday && styles.dayCellToday,
                          isMine && !cell.isToday && styles.dayCellMine,
                          dayIdx === 4 && styles.cellNoRightBorder,
                          pressed && styles.dayCellPressed,
                        ]}>
                        <View style={styles.dayCellTop}>
                          <Text
                            style={[
                              styles.dayNumber,
                              !cell.inMonth && styles.dayNumberMuted,
                              cell.isToday && styles.dayNumberToday,
                            ]}>
                            {cell.dayNumber}
                          </Text>
                          <View style={styles.dayIndicators}>
                            {completed ? (
                              <Text style={styles.checkIndicator}>✓</Text>
                            ) : checkedIn ? (
                              <View style={[styles.dotIndicator, { backgroundColor: colors.green }]} />
                            ) : cell.isOverride ? (
                              <View style={[styles.dotIndicator, { backgroundColor: colors.amber }]} />
                            ) : null}
                          </View>
                        </View>

                        {firstName ? (
                          <View
                            style={[
                              styles.staffPill,
                              {
                                backgroundColor: palette.bg,
                                borderColor: isMine ? colors.green : palette.border,
                                opacity: isDimmed ? 0.25 : 1,
                              },
                            ]}>
                            <MiniAvatar
                              name={cell.userName || firstName}
                              userId={cell.userId}
                              avatarUrl={cell.userAvatarUrl}
                              size={15}
                            />
                            <Text
                              numberOfLines={1}
                              style={[styles.staffPillName, { color: palette.text }]}>
                              {firstName}
                            </Text>
                          </View>
                        ) : cell.isHoliday ? (
                          <View style={styles.holidayPill}>
                            <Text numberOfLines={1} style={styles.holidayPillText}>
                              Libur
                            </Text>
                            {cell.holidayTitle ? (
                              <Text numberOfLines={1} style={styles.holidayTitleTiny}>
                                {cell.holidayTitle}
                              </Text>
                            ) : null}
                          </View>
                        ) : (
                          <Text style={[styles.emptyCellText, isDimmed && { opacity: 0.3 }]}>
                            Kosong
                          </Text>
                        )}
                        {cell.extraUsersCount > 0 ? (
                          <Text style={styles.extraCountText}>+{cell.extraUsersCount}</Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </Panel>
          ) : null}

          {calendar ? (
            <Panel style={styles.recapPanel}>
              <View style={styles.recapHeader}>
                <View style={styles.recapTitleGroup}>
                  <Text style={styles.recapTitle}>
                    Rekapan Piket · {formatMonthHeading(calendar.month)}
                  </Text>
                  <Text style={styles.recapSubtitle}>
                    Jumlah hari piket tiap akun bulan ini. Ketuk nama untuk sorot kalender.
                  </Text>
                </View>
                <View
                  style={[
                    styles.recapBadge,
                    calendar.workload.unassignedWeekdays === 0 && styles.recapBadgeFull,
                  ]}>
                  <Text
                    style={[
                      styles.recapBadgeText,
                      calendar.workload.unassignedWeekdays === 0 && styles.recapBadgeTextFull,
                    ]}>
                    {calendar.workload.assignedWeekdays}/{calendar.workload.totalWeekdays} hari
                  </Text>
                </View>
              </View>

              {calendar.workload.staffStats.length ? (
                <View style={styles.recapList}>
                  {calendar.workload.staffStats.map((stat) => {
                    const palette = getUserBadgeColors(stat.userId);
                    const pct =
                      stat.shiftCount > 0
                        ? Math.max(8, Math.round((stat.shiftCount / maxWorkloadShifts) * 100))
                        : 0;
                    const active = filterUserId === stat.userId;
                    return (
                      <Pressable
                        key={stat.userId}
                        accessibilityRole="button"
                        onPress={() => setFilterUserId(active ? null : stat.userId)}
                        style={[styles.recapRow, active && styles.recapRowActive]}>
                        <View style={styles.recapStaffCol}>
                          <MiniAvatar
                            name={stat.name}
                            userId={stat.userId}
                            avatarUrl={stat.avatarUrl}
                            size={24}
                          />
                          <View style={styles.recapNameWrap}>
                            <Text style={styles.recapStaffName} numberOfLines={1}>
                              {stat.name}
                            </Text>
                            <Text style={styles.recapStaffHours}>{stat.hours} jam</Text>
                          </View>
                        </View>
                        <View style={styles.recapCountWrap}>
                          <Text style={styles.recapDaysValue}>{stat.shiftCount} hari</Text>
                          <View style={styles.recapBarTrack}>
                            <View
                              style={[
                                styles.recapBarFill,
                                { width: `${pct}%`, backgroundColor: palette.bar },
                              ]}
                            />
                          </View>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <Text style={styles.recapSubtitle}>Belum ada petugas aktif untuk bulan ini.</Text>
              )}

              <Text style={styles.recapFooterText}>
                Total hari kerja Senin–Jumat: {calendar.workload.totalWeekdays} hari
                {calendar.workload.holidayWeekdays
                  ? ` · Libur: ${calendar.workload.holidayWeekdays} hari`
                  : ''}
                {calendar.workload.unassignedWeekdays > 0
                  ? ` · Belum terisi: ${calendar.workload.unassignedWeekdays} hari`
                  : ' · Semua hari kerja terisi'}
              </Text>
            </Panel>
          ) : null}

          {myPicketSchedules.length ? (
            <View style={styles.mySection}>
              <Text style={styles.mySectionTitle}>Piket Saya Terdekat</Text>
              {myPicketSchedules.map((item) => {
                const pill = formatScheduleStatus(item);
                const checkedIn = item.sessionStatus === 'in_progress';
                const completed =
                  item.sessionStatus === 'completed' || item.status === 'completed';
                const canAct = item.status === 'scheduled' && !completed;
                const dateBadge = getScheduleDateBadge(item.date);
                return (
                  <Panel key={`${item.kind}-${item.assignmentId}`} style={styles.scheduleCard}>
                    <View style={styles.dateBadge}>
                      <Text style={styles.dateNumber}>{dateBadge.day}</Text>
                      <Text style={styles.dateMonth}>{dateBadge.month}</Text>
                    </View>
                    <View style={styles.cardContent}>
                      <View style={styles.titleRow}>
                        <Text style={styles.title}>{item.title}</Text>
                        <StatusPill label={pill.label} tone={pill.tone} />
                      </View>
                      <Text style={styles.detail}>{formatScheduleDate(item.date)}</Text>
                      <Text style={styles.detail}>
                        {item.startTime}–{item.endTime} · {item.location}
                      </Text>
                      <Text style={styles.detail}>Petugas: {item.people || '-'}</Text>
                      <View style={styles.actions}>
                        <AppButton
                          compact
                          variant="outline"
                          title="Ajukan tukar"
                          disabled={!canAct || checkedIn}
                          onPress={() => {
                            setSelectedSchedule(item);
                            router.push({
                              pathname: '/swap',
                              params: { assignmentId: item.assignmentId, kind: item.kind },
                            });
                          }}
                        />
                        <AppButton
                          compact
                          title={completed ? 'Selesai' : checkedIn ? 'Absen keluar' : 'Absensi'}
                          disabled={!canAct}
                          onPress={() => {
                            setSelectedSchedule(item);
                            router.push({
                              pathname: '/attendance',
                              params: { scheduleId: item.id, kind: item.kind },
                            });
                          }}
                        />
                      </View>
                    </View>
                  </Panel>
                );
              })}
            </View>
          ) : null}
        </>
      ) : loading && !items.length ? (
        <ActivityIndicator color={colors.green} style={styles.loader} />
      ) : filteredTeaching.length ? (
        filteredTeaching.map((item) => {
          const pill = formatScheduleStatus(item);
          const checkedIn = item.sessionStatus === 'in_progress';
          const completed = item.sessionStatus === 'completed' || item.status === 'completed';
          const canAct = item.status === 'scheduled' && !completed;
          const dateBadge = getScheduleDateBadge(item.date);
          return (
            <Panel key={`${item.kind}-${item.assignmentId}`} style={styles.scheduleCard}>
              <View style={styles.dateBadge}>
                <Text style={styles.dateNumber}>{dateBadge.day}</Text>
                <Text style={styles.dateMonth}>{dateBadge.month}</Text>
              </View>
              <View style={styles.cardContent}>
                <View style={styles.titleRow}>
                  <Text style={styles.title}>{item.title}</Text>
                  <StatusPill label={pill.label} tone={pill.tone} />
                </View>
                <Text style={styles.detail}>{formatScheduleDate(item.date)}</Text>
                <Text style={styles.detail}>
                  {item.startTime}–{item.endTime} · {item.location}
                </Text>
                <Text style={styles.detail}>
                  {item.className ? `${item.className} · ` : ''}Asisten: {item.people || '-'}
                </Text>
                {item.lecturer ? <Text style={styles.detail}>Dosen: {item.lecturer}</Text> : null}
                {item.semester ? <Text style={styles.detail}>Semester: {item.semester}</Text> : null}
                <View style={styles.actions}>
                  <AppButton
                    compact
                    variant="outline"
                    title="Ajukan tukar"
                    disabled={!canAct || checkedIn}
                    onPress={() => {
                      setSelectedSchedule(item);
                      router.push({
                        pathname: '/swap',
                        params: { assignmentId: item.assignmentId, kind: item.kind },
                      });
                    }}
                  />
                  <AppButton
                    compact
                    title={completed ? 'Selesai' : checkedIn ? 'Absen keluar' : 'Absensi'}
                    disabled={!canAct}
                    onPress={() => {
                      setSelectedSchedule(item);
                      router.push({
                        pathname: '/attendance',
                        params: { scheduleId: item.id, kind: item.kind },
                      });
                    }}
                  />
                </View>
              </View>
            </Panel>
          );
        })
      ) : (
        <Panel style={styles.empty}>
          <Text style={styles.emptyTitle}>
            Belum ada jadwal mengajar {teachingDay === 'Semua' ? '' : `hari ${teachingDay}`}
          </Text>
          <Text style={styles.emptyText}>Tarik ke bawah untuk memuat ulang jadwal dari server.</Text>
        </Panel>
      )}

      <Pressable onPress={() => router.push('/leave')} style={styles.leaveLink}>
        <Text style={styles.leaveLinkText}>Tidak bisa hadir? Ajukan izin / sakit →</Text>
      </Pressable>

      <DayAssignmentModal
        day={selectedDay}
        staffOptions={calendar?.staffOptions || []}
        isAdmin={canManageSchedules}
        currentUserId={user?.id}
        onClose={() => setSelectedDay(null)}
        onSaved={async () => {
          bumpDataVersion();
          await loadScheduleData(false, true);
        }}
        onOpenAttendance={handleOpenAttendanceFromCalendar}
        onOpenSwap={handleOpenSwapFromCalendar}
      />

      <WeeklyTemplateModal
        visible={templateOpen}
        calendar={calendar}
        isAdmin={canManageSchedules}
        activeFilterUserId={filterUserId}
        onSelectFilterUser={setFilterUserId}
        onClose={() => setTemplateOpen(false)}
        onSaved={async () => {
          bumpDataVersion();
          await loadScheduleData(false, true);
        }}
      />

      <HolidayModal
        visible={holidayModalOpen}
        holidays={calendar?.holidays || []}
        today={calendar?.today || toDateKey(new Date())}
        isAdmin={canManageSchedules}
        onClose={() => setHolidayModalOpen(false)}
        onSaved={async () => {
          bumpDataVersion();
          await loadScheduleData(false, true);
        }}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 14 },
  calendarControlPanel: { gap: 12, padding: 14 },
  calendarTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  calendarHintCopy: {
    flex: 1,
    minWidth: 165,
    gap: 2,
  },
  calendarHintTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '800',
  },
  calendarHintSub: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 15,
  },
  templateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#FAFBFD',
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  calendarButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  templateButtonText: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  templateButtonIcon: {
    fontSize: 12,
  },
  monthNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#FAFBFD',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  monthArrowBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  monthArrowText: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 20,
  },
  monthCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  monthLabel: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '800',
  },
  todayChip: {
    borderRadius: 999,
    backgroundColor: '#EAF6F0',
    borderWidth: 1,
    borderColor: '#CBE6D8',
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  todayChipText: {
    color: colors.greenDark,
    fontSize: 11,
    fontWeight: '700',
  },
  todayChipMuted: {
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  todayChipMutedText: {
    color: colors.softMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  filterBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 10,
    backgroundColor: '#EAF6F0',
    borderWidth: 1,
    borderColor: '#CBE6D8',
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  filterBannerText: {
    color: colors.greenDark,
    fontSize: 12,
    fontWeight: '700',
  },
  filterClearText: {
    color: colors.greenDark,
    fontSize: 13,
    fontWeight: '800',
  },
  checkIndicator: {
    color: colors.greenDark,
    fontSize: 10,
    fontWeight: '900',
  },
  calendarGridPanel: {
    padding: 0,
    overflow: 'hidden',
  },
  weekdayHeaderRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    backgroundColor: '#FAFBFD',
  },
  weekdayHeaderCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRightWidth: 1,
    borderRightColor: colors.line,
  },
  weekdayHeaderText: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  weekRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  weekRowLast: {
    borderBottomWidth: 0,
  },
  dayCell: {
    flex: 1,
    minWidth: 0,
    minHeight: 72,
    padding: 5,
    gap: 5,
    borderRightWidth: 1,
    borderRightColor: colors.line,
    backgroundColor: colors.surface,
  },
  dayCellOutMonth: {
    backgroundColor: '#F8FAFC',
  },
  dayCellHoliday: {
    backgroundColor: '#F3F7FD',
  },
  holidayPill: {
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#C5D8F6',
    backgroundColor: colors.blueSoft,
    paddingHorizontal: 5,
    paddingVertical: 3,
    gap: 1,
  },
  holidayPillText: {
    color: colors.blue,
    fontSize: 9,
    fontWeight: '800',
  },
  holidayTitleTiny: {
    color: '#4F77B5',
    fontSize: 8,
    fontWeight: '600',
  },
  dayCellToday: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#EAB308',
  },
  dayCellMine: {
    backgroundColor: '#F5FBF8',
  },
  dayCellPressed: {
    opacity: 0.8,
  },
  cellNoRightBorder: {
    borderRightWidth: 0,
  },
  dayCellTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayNumber: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '700',
  },
  dayNumberMuted: {
    color: colors.softMuted,
  },
  dayNumberToday: {
    color: '#A16207',
    fontWeight: '800',
  },
  dayIndicators: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  dotIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  staffPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 7,
    borderWidth: 1,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  staffPillName: {
    flex: 1,
    fontSize: 10,
    fontWeight: '700',
  },
  emptyCellText: {
    color: colors.softMuted,
    fontSize: 10,
    marginTop: 4,
  },
  extraCountText: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: '700',
  },
  recapPanel: {
    gap: 11,
    padding: 14,
  },
  recapHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  recapTitleGroup: {
    flex: 1,
    gap: 2,
  },
  recapTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '800',
  },
  recapSubtitle: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 15,
  },
  recapBadge: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#F3D2A2',
    backgroundColor: colors.amberSoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  recapBadgeFull: {
    borderColor: '#CBE6D8',
    backgroundColor: colors.greenSoft,
  },
  recapBadgeText: {
    color: colors.amber,
    fontSize: 11,
    fontWeight: '800',
  },
  recapBadgeTextFull: {
    color: colors.greenDark,
  },
  recapList: {
    gap: 7,
  },
  recapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#FAFBFD',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  recapRowActive: {
    borderColor: colors.green,
    backgroundColor: '#F1F8F5',
  },
  recapStaffCol: {
    flex: 1.15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  recapNameWrap: {
    flex: 1,
    minWidth: 0,
  },
  recapStaffName: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  recapStaffHours: {
    color: colors.softMuted,
    fontSize: 10,
  },
  recapCountWrap: {
    flex: 0.85,
    alignItems: 'flex-end',
    gap: 4,
  },
  recapDaysValue: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '800',
  },
  recapBarTrack: {
    width: '100%',
    height: 7,
    borderRadius: 999,
    backgroundColor: '#EAEFF5',
    overflow: 'hidden',
  },
  recapBarFill: {
    height: '100%',
    borderRadius: 999,
  },
  recapFooterText: {
    color: colors.softMuted,
    fontSize: 10,
  },
  mySection: {
    gap: 10,
    marginTop: 4,
  },
  mySectionTitle: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '800',
    paddingHorizontal: 2,
  },
  errorPanel: { gap: 10, borderColor: '#F0DCD9', backgroundColor: colors.redSoft },
  errorText: { color: colors.red, fontSize: 12 },
  loader: { paddingVertical: 28 },
  scheduleCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 13 },
  dateBadge: {
    width: 45,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: 11,
    backgroundColor: '#F1F8F5',
  },
  dateNumber: { color: colors.greenDark, fontSize: 17, fontWeight: '800' },
  dateMonth: { color: '#7C988C', fontSize: 9, fontWeight: '700' },
  cardContent: { flex: 1, gap: 8 },
  titleRow: { alignItems: 'flex-start', gap: 7 },
  title: { color: '#344156', fontSize: 14, fontWeight: '700' },
  detail: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 3 },
  empty: { alignItems: 'center', gap: 7, paddingVertical: 28 },
  emptyTitle: { color: '#4A586D', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 11, textAlign: 'center' },
  leaveLink: { alignSelf: 'center', padding: 8 },
  leaveLinkText: { color: colors.greenDark, fontSize: 12, fontWeight: '700' },
});
