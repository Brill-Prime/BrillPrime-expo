import React, { useEffect, useRef, useState } from "react";
import { Text, View, StyleSheet, Animated, Image, Platform } from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SplashScreen from "expo-splash-screen";
import { useAuth } from "../contexts/AuthContext";

void SplashScreen.preventAutoHideAsync().catch((error) => {
  console.warn("Failed to keep native splash screen visible:", error);
});

const HOME_ROUTES = {
  consumer: "/home/consumer",
  merchant: "/home/merchant",
  driver: "/home/driver",
} as const;

const isHomeRole = (value: string): value is keyof typeof HOME_ROUTES =>
  Object.prototype.hasOwnProperty.call(HOME_ROUTES, value);

export default function SplashScreenComponent() {
  const router = useRouter();
  const { isAuthenticated, isLoading, role } = useAuth();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const [logoFailed, setLogoFailed] = useState(false);
  const [hasShownForFiveSeconds, setHasShownForFiveSeconds] = useState(false);

  useEffect(() => {
    const useNativeDriver = Platform.OS !== "web";
    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.1,
          duration: 1000,
          useNativeDriver,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.95,
          duration: 1000,
          useNativeDriver,
        }),
      ])
    );

    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver,
    }).start();
    pulseAnimation.start();

    const splashTimer = setTimeout(() => setHasShownForFiveSeconds(true), 5000);
    void SplashScreen.hideAsync().catch((error) => {
      console.warn("Failed to hide native splash screen:", error);
    });

    return () => {
      clearTimeout(splashTimer);
      pulseAnimation.stop();
    };
  }, [fadeAnim, pulseAnim]);

  useEffect(() => {
    if (!hasShownForFiveSeconds || isLoading) return;

    let isMounted = true;
    const navigateFromSplash = async () => {
      try {
        const hasSeenOnboarding =
          (await AsyncStorage.getItem("hasSeenOnboarding")) === "true";
        if (!isMounted) return;

        if (!hasSeenOnboarding) {
          router.replace("/onboarding/screen1");
          return;
        }

        if (isAuthenticated && role && isHomeRole(role)) {
          router.replace(HOME_ROUTES[role]);
          return;
        }

        router.replace("/auth/role-selection");
      } catch (error) {
        console.error("Unable to resolve startup route:", error);
        if (isMounted) router.replace("/onboarding/screen1");
      }
    };

    void navigateFromSplash();
    return () => {
      isMounted = false;
    };
  }, [hasShownForFiveSeconds, isAuthenticated, isLoading, role, router]);

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.logoContainer,
          {
            opacity: fadeAnim,
            transform: [{ scale: pulseAnim }],
          },
        ]}
      >
        {logoFailed ? (
          <Text style={styles.fallbackLogo}>BP</Text>
        ) : (
          <Image
            source={require("../assets/images/logo.png")}
            style={styles.logoImage}
            resizeMode="contain"
            onError={() => setLogoFailed(true)}
            accessibilityLabel="BrillPrime Logo"
          />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  logoContainer: {
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    height: "100%",
  },
  logoImage: {
    width: 200,
    height: 200,
  },
  fallbackLogo: {
    color: "#2563eb",
    fontSize: 48,
    fontWeight: "bold",
  },
});
