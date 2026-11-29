import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";

const VALID_ROLES = new Set(["consumer", "merchant", "driver"]);
type UserRole = "consumer" | "merchant" | "driver";
const isUserRole = (value: unknown): value is UserRole =>
  typeof value === "string" && VALID_ROLES.has(value);

export function useRoleSelectionGate() {
  const router = useRouter();
  const { roleSelectionComplete, role } = useLocalSearchParams<{
    roleSelectionComplete?: string | string[];
    role?: string | string[];
  }>();
  const [isAllowed, setIsAllowed] = useState(false);
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);

  useEffect(() => {
    let isMounted = true;
    const hasRoleSelectionParam = Array.isArray(roleSelectionComplete)
      ? roleSelectionComplete.includes("true")
      : roleSelectionComplete === "true";
    const routeRole = Array.isArray(role) ? role[0] : role;

    const verifyRoleSelection = async () => {
      if (!hasRoleSelectionParam) {
        router.replace("/auth/role-selection");
        return;
      }

      try {
        const storedRole = isUserRole(routeRole)
          ? routeRole
          : await AsyncStorage.getItem("selectedRole");
        if (!isMounted) return;

        if (isUserRole(storedRole)) {
          if (storedRole !== (await AsyncStorage.getItem("selectedRole"))) {
            await AsyncStorage.setItem("selectedRole", storedRole);
          }
          if (!isMounted) return;
          setSelectedRole(storedRole);
          setIsAllowed(true);
        } else {
          router.replace("/auth/role-selection");
        }
      } catch (error) {
        console.error("Unable to verify role selection:", error);
        router.replace("/auth/role-selection");
      }
    };

    void verifyRoleSelection();
    return () => {
      isMounted = false;
    };
  }, [role, roleSelectionComplete, router]);

  return { isAllowed, selectedRole };
}
