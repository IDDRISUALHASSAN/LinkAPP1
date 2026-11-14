import { ArrowLeft, Menu } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import HeaderBell from "@/components/HeaderBell";

export function drawerStackOptions(initialRouteName, showBackButton = false) {
  return ({ navigation, route }) => {
    const drawerNavigation = navigation.getParent();
    const isSectionRoot = route.name === initialRouteName;

    const goBack = () => {
      const routeHistory =
        drawerNavigation
          ?.getState?.()
          ?.history?.filter((item) => item.type === "route") ?? [];

      if (routeHistory.length > 1) {
        drawerNavigation.goBack();
      } else {
        drawerNavigation?.navigate?.("(tabs)");
      }
    };

    const toggleDrawer = () => drawerNavigation?.toggleDrawer?.();

    return {
      headerShown: true,
      headerStyle: { backgroundColor: "#05a31dff" },
      headerTintColor: "#fff",
      headerTitleStyle: { fontWeight: "bold" },
      headerLeft: isSectionRoot
        ? () =>
            showBackButton ? (
              <Pressable
                onPress={goBack}
                style={styles.menuButton}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                hitSlop={10}
              >
                <ArrowLeft size={24} color="#fff" />
              </Pressable>
            ) : (
              <Pressable
                onPress={toggleDrawer}
                style={styles.menuButton}
                accessibilityRole="button"
                accessibilityLabel="Open navigation menu"
                hitSlop={10}
              >
                <Menu size={24} color="#fff" />
              </Pressable>
            )
        : undefined,
      headerRight: () => (
        <View style={styles.headerActions}>
          {showBackButton && (
            <Pressable
              onPress={toggleDrawer}
              style={styles.menuButton}
              accessibilityRole="button"
              accessibilityLabel="Open navigation menu"
              hitSlop={10}
            >
              <Menu size={24} color="#fff" />
            </Pressable>
          )}
          <HeaderBell />
        </View>
      ),
    };
  };
}

const styles = StyleSheet.create({
  menuButton: {
    width: 48,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  headerActions: {
    alignItems: "center",
    flexDirection: "row",
  },
});
