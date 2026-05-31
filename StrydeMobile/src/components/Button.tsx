import React from 'react';
import {
  TouchableOpacity, Text, StyleSheet,
  ActivityIndicator, ViewStyle, View,
} from 'react-native';
import { useTheme } from '../hooks/useTheme';

interface ButtonProps {
  title: string;
  onPress: () => void;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  style?: ViewStyle;
  disabled?: boolean;
  icon?: React.ReactNode;
}

export function Button({
  title, onPress, loading,
  variant = 'primary', size = 'md',
  style, disabled, icon,
}: ButtonProps) {
  const { colors, isDark } = useTheme();

  const sizeStyles = {
    sm: { paddingVertical: 9,  paddingHorizontal: 16 },
    md: { paddingVertical: 13, paddingHorizontal: 22 },
    lg: { paddingVertical: 16, paddingHorizontal: 28 },
  };
  const textSizes = { sm: 13, md: 14, lg: 16 };

  const bgMap: Record<string, string> = {
    primary:  colors.primary,
    secondary:'transparent',
    danger:   colors.danger,
    ghost:    'transparent',
    outline:  'transparent',
  };
  const textColorMap: Record<string, string> = {
    primary:  '#fff',
    secondary: colors.primary,
    danger:   '#fff',
    ghost:    colors.primary,
    outline:  colors.primary,
  };
  const shadowStyle = variant === 'primary' && !disabled ? {
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.38,
    shadowRadius: 14,
    elevation: 6,
  } : {};

  const hasBorder = variant === 'secondary' || variant === 'outline';

  return (
    <TouchableOpacity
      style={[
        styles.btn,
        sizeStyles[size],
        { backgroundColor: bgMap[variant] },
        hasBorder && { borderWidth: 1.5, borderColor: colors.primary },
        shadowStyle,
        (loading || disabled) && styles.disabled,
        style,
      ]}
      onPress={onPress}
      disabled={loading || disabled}
      activeOpacity={0.78}
    >
      {loading ? (
        <ActivityIndicator color={textColorMap[variant]} size="small" />
      ) : (
        <View style={styles.row}>
          {icon && <View style={styles.iconGap}>{icon}</View>}
          <Text style={[styles.text, { color: textColorMap[variant], fontSize: textSizes[size] }]}>
            {title}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn:      {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9999,
  },
  disabled: { opacity: 0.42 },
  row:      { flexDirection: 'row', alignItems: 'center' },
  iconGap:  { marginRight: 7 },
  text:     { fontWeight: '700', letterSpacing: 0.1 },
});
