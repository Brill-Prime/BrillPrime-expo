import React from "react";
import { View, Text } from "react-native";

// Password resets are sent by Firebase from authService.requestPasswordReset.
// This route is not a server endpoint and is retained only for Expo Router compatibility.
export default function SendResetEmailAPI() {
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
      <Text>API Route: Send Reset Email</Text>
      <Text>This would be handled server-side in production</Text>
    </View>
  );
}