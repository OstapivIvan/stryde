/**
 * record.tsx — placeholder that immediately redirects to the session
 * creation flow. In the tab bar this tab is never actually "shown" as a
 * screen; the centre "+" button navigates to /sessions/create directly.
 * This file just ensures Expo Router has a registered route for the slot.
 */
import { Redirect } from 'expo-router';

export default function RecordTab() {
  return <Redirect href="/sessions/create" />;
}
