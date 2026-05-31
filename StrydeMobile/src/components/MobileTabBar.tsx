import React, {useEffect, useRef} from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
  Animated,
} from "react-native";
import {useRouter, usePathname} from "expo-router";
import {useSafeAreaInsets} from "react-native-safe-area-context";
import {Home, Zap, Plus, BarChart2, User} from "lucide-react-native";
import {useTheme} from "../hooks/useTheme";

type TabItem =
  | {
      href: string;
      icon: React.ComponentType<any>;
      label: string;
      isRecord?: false;
    }
  | {href: null; icon: React.ComponentType<any>; label: string; isRecord: true};

const TABS: TabItem[] = [
  {href: "/(tabs)/", icon: Home, label: "Home"},
  {href: "/sessions", icon: Zap, label: "Sessions"},
  {href: null, icon: Plus, label: "", isRecord: true},
  {href: "/(tabs)/stats", icon: BarChart2, label: "Stats"},
  {href: "/(tabs)/profile", icon: User, label: "You"},
];

export function MobileTabBar() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const {colors, isDark} = useTheme();

  // Pulse animation for the FAB (stops if recording — future enhancement)
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1200,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1200,
          useNativeDriver: true,
        }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  const pulseScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.5],
  });
  const pulseOpacity = pulse.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.45, 0.12, 0],
  });

  const bottomPad = Math.max(insets.bottom, 8);

  const barBg = isDark ? "rgba(17,37,52,0.88)" : "rgba(255,255,255,0.94)";
  const topBorder = isDark ? "#1E3D50" : "#C8E4EF";
  const muted = isDark ? "#4A7A8A" : "#8FAEBC";

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: barBg,
          borderTopColor: topBorder,
          paddingBottom: bottomPad,
        },
      ]}
    >
      {TABS.map((tab, i) => {
        if (tab.isRecord) {
          return (
            <Pressable
              key="record"
              onPress={() => router.push("/sessions/create")}
              style={styles.recordWrap}
              accessibilityLabel="Start recording"
            >
              {/* Pulsing halo */}
              <Animated.View
                style={[
                  styles.pulse,
                  {
                    borderColor: colors.accent,
                    transform: [{scale: pulseScale}],
                    opacity: pulseOpacity,
                  },
                ]}
              />
              <View
                style={[styles.recordBtn, {backgroundColor: colors.primary}]}
              >
                <Plus size={26} strokeWidth={2.6} color="#fff" />
              </View>
            </Pressable>
          );
        }

        const isActive =
          tab.href === "/(tabs)/"
            ? pathname === "/" ||
              pathname === "/index" ||
              pathname === "/(tabs)" ||
              pathname === "/(tabs)/index"
            : pathname.startsWith(tab.href!.replace("/(tabs)", ""));

        const iconColor = isActive ? colors.primary : muted;

        return (
          <Pressable
            key={i}
            onPress={() => router.push(tab.href as string)}
            style={styles.tabItem}
            accessibilityLabel={tab.label}
          >
            <tab.icon
              size={22}
              strokeWidth={isActive ? 2.4 : 1.8}
              color={iconColor}
            />
            <Text style={[styles.label, {color: iconColor}]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderTopWidth: 1,
    paddingTop: 10,
    ...(Platform.OS === "ios"
      ? ({backdropFilter: "blur(16px) saturate(1.4)"} as any)
      : {}),
  },
  tabItem: {flex: 1, alignItems: "center", gap: 3, paddingBottom: 2},
  label: {fontSize: 10, fontWeight: "600", letterSpacing: 0.1},

  recordWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -18,
  },
  recordBtn: {
    width: 58,
    height: 58,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#2B9EC8",
    shadowOffset: {width: 0, height: 10},
    shadowOpacity: 0.5,
    shadowRadius: 18,
    elevation: 10,
  },
  pulse: {
    position: "absolute",
    width: 58,
    height: 58,
    borderRadius: 999,
    borderWidth: 2,
  },
});
