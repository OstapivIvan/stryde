import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet, TextInputProps } from 'react-native';
import { useTheme } from '../hooks/useTheme';
import { RADIUS } from '../constants';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  icon?: React.ReactNode;
}

export function Input({ label, error, style, icon, ...props }: InputProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View style={styles.wrapper}>
      {label && <Text style={styles.label}>{label}</Text>}
      <View style={[
        styles.inputWrap,
        focused && styles.inputFocused,
        !!error && styles.inputError,
      ]}>
        {icon && <View style={styles.iconSlot}>{icon}</View>}
        <TextInput
          style={[styles.input, icon && styles.inputWithIcon, style]}
          placeholderTextColor={colors.textMuted}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...props}
        />
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const makeStyles = (colors: ReturnType<typeof import('../hooks/useTheme').useTheme>['colors']) =>
  StyleSheet.create({
    wrapper: { marginBottom: 16 },
    label: {
      color: colors.textSecondary,
      fontSize: 13,
      marginBottom: 7,
      fontWeight: '600',
      letterSpacing: 0.2,
    },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surfaceAlt,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,   // --radius-md per Stryde spec
      overflow: 'hidden',
    },
    inputFocused: { borderColor: colors.primary, borderWidth: 1.5 },
    inputError:   { borderColor: colors.danger,  borderWidth: 1.5 },
    iconSlot:     { paddingLeft: 14 },
    input: {
      flex: 1,
      paddingHorizontal: 14,
      paddingVertical: 13,
      color: colors.textPrimary,
      fontSize: 15,
    },
    inputWithIcon: { paddingLeft: 10 },
    error: {
      color: colors.danger,
      fontSize: 12,
      marginTop: 5,
      fontWeight: '500',
    },
  });
