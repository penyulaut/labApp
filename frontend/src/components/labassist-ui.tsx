import { PropsWithChildren, ReactNode } from "react";
import {
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { AuthenticatedImage } from "@/components/authenticated-image";
import { colors } from "@/constants/labassist";

export function Page({
  children,
  refreshing,
  onRefresh,
}: PropsWithChildren<{
  refreshing?: boolean;
  onRefresh?: () => void;
}>) {
  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={Boolean(refreshing)}
              onRefresh={onRefresh}
              tintColor={colors.green}
              colors={[colors.green]}
            />
          ) : undefined
        }
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function BrandHeader({
  onNotifications,
}: {
  onNotifications?: () => void;
}) {
  return (
    <View style={styles.brandHeader}>
      <View style={styles.brandMark}>
        <Image
          source={require("../../assets/images/logolab/logoaslabterang.png")}
          style={styles.brandImage}
          resizeMode="contain"
        />
      </View>
      <View style={styles.brandCopy}>
        <Text style={styles.brandName}>Laboratorium Informatika</Text>
        <Text style={styles.brandSub}>LABORATORY PORTAL</Text>
      </View>
      {onNotifications ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Notifikasi"
          onPress={onNotifications}
          style={styles.notificationButton}
        >
          <Text style={styles.notificationGlyph}>♧</Text>
          <View style={styles.notificationDot} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function ScreenHeading({
  eyebrow,
  title,
  subtitle,
  onBack,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  onBack?: () => void;
  action?: ReactNode;
}) {
  return (
    <View style={styles.screenHeading}>
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          onPress={onBack}
          style={styles.backButton}
        >
          <Text style={styles.backGlyph}>‹</Text>
          <Text style={styles.backText}>Kembali</Text>
        </Pressable>
      ) : null}
      {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
      <View style={styles.headingRow}>
        <Text style={styles.pageTitle}>{title}</Text>
        {action}
      </View>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function Panel({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

export function SectionTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.sectionHeading}>
      <View style={styles.sectionTitleCopy}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? (
          <Text style={styles.sectionSubtitle}>{subtitle}</Text>
        ) : null}
      </View>
      {action}
    </View>
  );
}

export function AppButton({
  title,
  onPress,
  variant = "primary",
  disabled = false,
  compact = false,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "outline" | "danger";
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        variant === "primary" && styles.buttonPrimary,
        variant === "outline" && styles.buttonOutline,
        variant === "danger" && styles.buttonDanger,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          variant === "outline" && styles.buttonOutlineText,
          variant === "danger" && styles.buttonDangerText,
          disabled && styles.buttonDisabledText,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export function TextField({
  label,
  multiline = false,
  ...props
}: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...props}
        multiline={multiline}
        placeholderTextColor={colors.softMuted}
        style={[styles.input, multiline && styles.multiline, props.style]}
        textAlignVertical={multiline ? "top" : "center"}
      />
    </View>
  );
}

export function ChoiceChips({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string;
  options: string[];
  selected: string;
  onSelect: (value: string) => void;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.chipRow}>
        {options.map((option) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: selected === option }}
            key={option}
            onPress={() => onSelect(option)}
            style={[
              styles.choiceChip,
              selected === option && styles.choiceChipSelected,
            ]}
          >
            <Text
              style={[
                styles.choiceText,
                selected === option && styles.choiceTextSelected,
              ]}
            >
              {option}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function StatusPill({
  label,
  tone = "green",
}: {
  label: string;
  tone?: "green" | "amber" | "gray" | "blue";
}) {
  return (
    <View
      style={[
        styles.statusPill,
        tone === "green" && styles.statusGreen,
        tone === "amber" && styles.statusAmber,
        tone === "gray" && styles.statusGray,
        tone === "blue" && styles.statusBlue,
      ]}
    >
      <View
        style={[
          styles.statusDot,
          tone === "green" && styles.dotGreen,
          tone === "amber" && styles.dotAmber,
          tone === "gray" && styles.dotGray,
          tone === "blue" && styles.dotBlue,
        ]}
      />
      <Text
        style={[
          styles.statusText,
          tone === "green" && styles.textGreen,
          tone === "amber" && styles.textAmber,
          tone === "gray" && styles.textGray,
          tone === "blue" && styles.textBlue,
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export function DemoNotice({ children }: PropsWithChildren) {
  return (
    <View style={styles.demoNotice}>
      <Text style={styles.noticeMark}>i</Text>
      <Text style={styles.demoNoticeText}>{children}</Text>
    </View>
  );
}

export function Avatar({
  initials,
  avatarUrl,
  large = false,
}: {
  initials: string;
  avatarUrl?: string | null;
  large?: boolean;
}) {
  return (
    <View style={[styles.avatar, large && styles.avatarLarge]}>
      {avatarUrl ? (
        <AuthenticatedImage
          path={avatarUrl}
          style={styles.avatarImage}
          contentFit="cover"
        />
      ) : (
        <Text style={[styles.avatarText, large && styles.avatarTextLarge]}>
          {initials}
        </Text>
      )}
    </View>
  );
}

export function Divider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  page: {
    width: "100%",
    maxWidth: Platform.OS === "web" ? 540 : undefined,
    alignSelf: "center",
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: Platform.OS === "web" ? 96 : 34,
    gap: 16,
  },
  brandHeader: {
    minHeight: 47,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandMark: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    backgroundColor: colors.green,
  },
  brandGlyph: { color: "#FFFFFF", fontSize: 21, fontWeight: "800" },
  brandCopy: { flex: 1, gap: 2 },
  brandName: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  brandImage: {
    width: 40,
    height: 40,
  },
  brandSub: {
    color: colors.softMuted,
    fontSize: 8,
    fontWeight: "700",
    letterSpacing: 1.1,
  },
  notificationButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  notificationGlyph: { color: colors.muted, fontSize: 20 },
  notificationDot: {
    position: "absolute",
    top: 8,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#E57768",
  },
  screenHeading: { gap: 6 },
  backButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 2,
  },
  backGlyph: { color: colors.greenDark, fontSize: 27, lineHeight: 28 },
  backText: { color: colors.greenDark, fontSize: 13, fontWeight: "700" },
  eyebrow: {
    color: colors.softMuted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.1,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  pageTitle: {
    flex: 1,
    color: colors.ink,
    fontSize: 25,
    fontWeight: "800",
    letterSpacing: -0.6,
  },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  panel: {
    padding: 16,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  sectionTitleCopy: { flex: 1, gap: 4 },
  sectionTitle: { color: "#28354A", fontSize: 16, fontWeight: "700" },
  sectionSubtitle: { color: colors.softMuted, fontSize: 12, lineHeight: 17 },
  button: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: 11,
    borderWidth: 1,
  },
  buttonCompact: { minHeight: 36, paddingHorizontal: 12, borderRadius: 9 },
  buttonPrimary: { borderColor: colors.green, backgroundColor: colors.green },
  buttonOutline: { borderColor: colors.line, backgroundColor: colors.surface },
  buttonDanger: { borderColor: "#F0DCD9", backgroundColor: colors.redSoft },
  buttonDisabled: { borderColor: "#E9EDF1", backgroundColor: "#E9EDF1" },
  buttonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  buttonOutlineText: { color: "#586579" },
  buttonDangerText: { color: colors.red },
  buttonDisabledText: { color: colors.softMuted },
  pressed: { opacity: 0.78 },
  field: { gap: 7 },
  fieldLabel: { color: "#536176", fontSize: 12, fontWeight: "700" },
  input: {
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.ink,
    borderWidth: 1,
    borderColor: "#E3E8EE",
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    fontSize: 14,
  },
  multiline: { minHeight: 94, paddingTop: 12 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choiceChip: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
  },
  choiceChipSelected: {
    borderColor: "#B7DFD1",
    backgroundColor: colors.greenSoft,
  },
  choiceText: { color: colors.muted, fontSize: 12, fontWeight: "600" },
  choiceTextSelected: { color: colors.greenDark },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
  },
  statusGreen: { backgroundColor: colors.greenSoft },
  statusAmber: { backgroundColor: colors.amberSoft },
  statusGray: { backgroundColor: "#F1F3F6" },
  statusBlue: { backgroundColor: colors.blueSoft },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  dotGreen: { backgroundColor: colors.green },
  dotAmber: { backgroundColor: colors.amber },
  dotGray: { backgroundColor: "#9AA6B5" },
  dotBlue: { backgroundColor: colors.blue },
  statusText: { fontSize: 10, fontWeight: "700" },
  textGreen: { color: colors.greenDark },
  textAmber: { color: "#B58235" },
  textGray: { color: colors.muted },
  textBlue: { color: colors.blue },
  demoNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    padding: 12,
    borderRadius: 11,
    backgroundColor: "#F0F5F7",
  },
  noticeMark: {
    width: 17,
    height: 17,
    overflow: "hidden",
    color: "#6B879B",
    borderWidth: 1,
    borderColor: "#AEBFCB",
    borderRadius: 9,
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
  },
  demoNoticeText: { flex: 1, color: "#76879A", fontSize: 11, lineHeight: 16 },
  avatar: {
    width: 35,
    height: 35,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: "#F3DFC7",
  },
  avatarLarge: { width: 65, height: 65, borderRadius: 20 },
  avatarImage: { width: "100%", height: "100%" },
  avatarText: { color: "#72512E", fontSize: 11, fontWeight: "800" },
  avatarTextLarge: { fontSize: 18 },
  divider: { height: 1, backgroundColor: "#F0F2F5" },
});
