import React from "react";
import {View, useWindowDimensions} from "react-native";
import {Tabs} from "expo-router";
import {useTheme} from "../../src/hooks/useTheme";
import {TopBar} from "../../src/components/TopBar";
import {MobileTabBar} from "../../src/components/MobileTabBar";
import {WebNav} from "../../src/components/WebNav";

/** Switch to desktop nav above this width (px) */
const DESKTOP_BREAKPOINT = 768;

/** Max content width on desktop — focused single-column layout */
const CONTENT_MAX_WIDTH = 680;

export default function TabsLayout() {
  const {width} = useWindowDimensions();
  const {colors} = useTheme();
  const isDesktop = width >= DESKTOP_BREAKPOINT;

  return (
    <View style={{flex: 1, backgroundColor: colors.background}}>
      {/* Desktop: sticky top nav */}
      {isDesktop && <WebNav />}

      {/* Center-column wrapper — only on desktop */}
      <View style={{flex: 1, alignItems: isDesktop ? "center" : undefined}}>
        <View
          style={{
            flex: 1,
            width: "100%",
            maxWidth: isDesktop ? CONTENT_MAX_WIDTH : undefined,
          }}
        >
          <Tabs
            // Single stable callback — reads isDesktop from closure on every render
            tabBar={() => (isDesktop ? <View /> : <MobileTabBar />)}
            screenOptions={{
              headerShown: !isDesktop,
              header: () => <TopBar />,
              // suppress built-in tab bar chrome
              tabBarStyle: {display: "none"},
            }}
          >
            <Tabs.Screen name="index" options={{title: "Home"}} />
            <Tabs.Screen name="feed" options={{title: "Feed", href: null}} />
            <Tabs.Screen name="record" options={{title: "Record"}} />
            <Tabs.Screen name="stats" options={{title: "Stats"}} />
            <Tabs.Screen name="profile" options={{title: "You"}} />

            {/* ── Hidden tabs (accessible via stack navigation) ────────── */}
            <Tabs.Screen
              name="workouts/index"
              options={{title: "Workouts", href: null}}
            />
            <Tabs.Screen
              name="sessions/index"
              options={{title: "Sessions", href: null}}
            />
            <Tabs.Screen
              name="recommendations"
              options={{title: "Training Plan", href: null}}
            />
            <Tabs.Screen
              name="readiness"
              options={{title: "Readiness", href: null}}
            />
            <Tabs.Screen
              name="programs"
              options={{title: "Programs", href: null}}
            />
          </Tabs>
        </View>
      </View>
    </View>
  );
}
