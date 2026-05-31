import {Redirect} from "expo-router";

// Catch-all for unmatched routes (e.g. exp:// deep links from Expo Go tunnel).
export default function NotFound() {
  return <Redirect href="/" />;
}
