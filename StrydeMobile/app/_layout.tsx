import React, {useEffect} from "react";
import {Stack, useSegments, useRouter} from "expo-router";
import {QueryClient, QueryClientProvider} from "@tanstack/react-query";
import {StatusBar} from "expo-status-bar";
import {AuthContext, useAuthState} from "../src/hooks/useAuth";
import {ThemeProvider, useTheme} from "../src/hooks/useTheme";
import {ActivityIndicator, View} from "react-native";

const queryClient = new QueryClient({
  defaultOptions: {queries: {retry: 1, staleTime: 30_000}},
});

function AuthGuard({isAuthenticated}: {isAuthenticated: boolean}) {
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    const inAuth = segments[0] === "(auth)";
    if (!isAuthenticated && !inAuth) {
      router.replace("/(auth)/login");
    } else if (isAuthenticated && inAuth) {
      router.replace("/");
    }
  }, [isAuthenticated, segments]);

  return null;
}

function RootNav() {
  const auth = useAuthState();
  const {colors, isDark} = useTheme();

  if (auth.isLoading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: colors.background,
        }}
      >
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  return (
    <AuthContext.Provider value={auth}>
      <StatusBar style={isDark ? "light" : "dark"} />
      <AuthGuard isAuthenticated={auth.isAuthenticated} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {backgroundColor: colors.background},
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(auth)/login" />
        <Stack.Screen name="(auth)/register" />
        <Stack.Screen
          name="workouts/[id]"
          options={{
            headerShown: true,
            headerTitle: "Workout",
            headerStyle: {backgroundColor: colors.surface},
            headerTintColor: colors.textPrimary,
          }}
        />
        <Stack.Screen
          name="workouts/create"
          options={{
            headerShown: true,
            headerTitle: "New Workout",
            headerStyle: {backgroundColor: colors.surface},
            headerTintColor: colors.textPrimary,
          }}
        />
        <Stack.Screen
          name="sessions/[id]"
          options={{
            headerShown: true,
            headerTitle: "Session",
            headerStyle: {backgroundColor: colors.surface},
            headerTintColor: colors.textPrimary,
          }}
        />
        <Stack.Screen
          name="sessions/create"
          options={{
            headerShown: true,
            headerTitle: "Log Session",
            headerStyle: {backgroundColor: colors.surface},
            headerTintColor: colors.textPrimary,
          }}
        />
        <Stack.Screen name="sessions/track" options={{headerShown: false}} />
        <Stack.Screen name="programs/[id]" options={{headerShown: false}} />
        <Stack.Screen name="programs/create" options={{headerShown: false}} />
        <Stack.Screen
          name="programs/enrollment/[id]"
          options={{headerShown: false}}
        />
        <Stack.Screen name="messages" options={{headerShown: false}} />
        <Stack.Screen name="notifications" options={{headerShown: false}} />
      </Stack>
    </AuthContext.Provider>
  );
}

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RootNav />
      </ThemeProvider>
    </QueryClientProvider>
  );
}
