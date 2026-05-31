import React, {useState} from "react";
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import {Link} from "expo-router";
import {Mail, Lock} from "lucide-react-native";
import {useAuth} from "../../src/hooks/useAuth";
import {useTheme} from "../../src/hooks/useTheme";
import {Input} from "../../src/components/Input";
import {Button} from "../../src/components/Button";
import {RADIUS} from "../../src/constants";
import {Logo} from "../../src/components/Logo";

export default function LoginScreen() {
  const {login} = useAuth();
  const {colors} = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setError(null);
    if (!email || !password) {
      setError("Please fill in all fields");
      return;
    }
    setLoading(true);
    try {
      await login(email, password);
    } catch (e: any) {
      setError(e?.response?.data?.detail ?? "Invalid email or password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{flex: 1, backgroundColor: colors.background}}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.centreWrap}>
          <View style={styles.brand}>
            <View style={[styles.glowRing, {borderColor: colors.primary}]} />
            <Logo variant="mark" width={88} height={88} />
            <Text style={[styles.appName, {color: colors.textPrimary}]}>
              Stryde
            </Text>
            <Text style={[styles.tagline, {color: colors.textSecondary}]}>
              Train smarter. Track deeper.
            </Text>
          </View>

          <View
            style={[
              styles.card,
              {backgroundColor: colors.surface, borderColor: colors.border},
            ]}
          >
            <View
              style={[styles.accentBar, {backgroundColor: colors.primary}]}
            />

            <Text style={[styles.cardTitle, {color: colors.textPrimary}]}>
              Welcome back
            </Text>
            <Text style={[styles.cardSub, {color: colors.textSecondary}]}>
              Sign in to continue
            </Text>

            <Input
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="you@example.com"
              icon={
                <Mail size={17} strokeWidth={1.8} color={colors.textMuted} />
              }
            />
            <Input
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="••••••••"
              icon={
                <Lock size={17} strokeWidth={1.8} color={colors.textMuted} />
              }
            />
            {error && (
              <Text style={[styles.errorText, {color: colors.danger ?? "#ef4444"}]}>
                {error}
              </Text>
            )}
            <Button
              title="Sign In"
              onPress={handleLogin}
              loading={loading}
              style={styles.submitBtn}
            />
          </View>

          <View style={styles.footer}>
            <Text style={{color: colors.textSecondary, fontSize: 14}}>
              Don't have an account?{" "}
            </Text>
            <Link href="/(auth)/register">
              <Text
                style={{color: colors.primary, fontWeight: "700", fontSize: 14}}
              >
                Register
              </Text>
            </Link>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  centreWrap: {width: "100%", maxWidth: 420} as any,

  // Brand
  brand: {alignItems: "center", marginBottom: 40},
  glowRing: {
    position: "absolute",
    top: -8,
    width: 104,
    height: 104,
    borderRadius: 52,
    borderWidth: 1,
    opacity: 0.35,
  },
  logo: {width: 88, height: 88, borderRadius: 22, marginBottom: 16},
  appName: {
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  tagline: {fontSize: 13, letterSpacing: 0.3},

  // Card
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 24,
    marginBottom: 20,
    overflow: "hidden",
  },
  accentBar: {height: 3, borderRadius: 2, marginBottom: 20, width: 40},
  cardTitle: {fontSize: 20, fontWeight: "700", marginBottom: 2},
  cardSub: {fontSize: 13, marginBottom: 22},
  errorText: {fontSize: 13, marginBottom: 10, textAlign: "center"},
  submitBtn: {marginTop: 8, borderRadius: RADIUS.xl},

  // Footer
  footer: {flexDirection: "row", justifyContent: "center"},
});
