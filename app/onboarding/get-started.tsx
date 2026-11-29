import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";

export default function GetStartedScreen() {
  const router = useRouter();

  const handleGetStarted = async () => {
    try {
      await AsyncStorage.setItem("hasSeenOnboarding", "true");
      router.replace("/auth/role-selection");
    } catch (error) {
      console.error("Unable to save onboarding completion:", error);
      router.replace("/auth/role-selection");
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Image
          source={require("../../assets/images/logo.png")}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="BrillPrime Logo"
        />
        <Text style={styles.title}>Ready to get started?</Text>
        <Text style={styles.description}>
          Choose how you want to use Brill Prime and create or access your account.
        </Text>
      </View>
      <TouchableOpacity
        style={styles.button}
        onPress={handleGetStarted}
        activeOpacity={0.9}
      >
        <Text style={styles.buttonText}>Get Started</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  content: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    maxWidth: 400,
  },
  logo: {
    width: 140,
    height: 110,
    marginBottom: 32,
  },
  title: {
    color: "#0B1A51",
    fontSize: 26,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: 16,
  },
  description: {
    color: "#888888",
    fontSize: 16,
    lineHeight: 24,
    textAlign: "center",
  },
  button: {
    width: "100%",
    maxWidth: 400,
    minHeight: 52,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgb(11, 26, 81)",
    borderRadius: 28,
    paddingHorizontal: 24,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
});
