import { Tabs, useRouter, useSegments } from "expo-router";
import { Home, Play } from "lucide-react-native";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PanResponder, View } from "react-native";
import { TabSwipeContext } from "@/components/navigation/TabSwipeContext";
import { useUnreadChats } from "@/services/chatUnread";

export default function TabLayout() {
  const router = useRouter();
  const segments = useSegments();
  const unreadChats = useUnreadChats();
  const activeTab = segments[segments.length - 1];
  const activeTabRef = useRef(activeTab);
  const swipeInProgressRef = useRef(false);
  const [swipeResponder, setSwipeResponder] = useState(null);

  useLayoutEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    setSwipeResponder(
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_event, { dx, dy }) => {
          const isHorizontal = Math.abs(dx) > 20 && Math.abs(dx) > Math.abs(dy);
          if (isHorizontal) swipeInProgressRef.current = true;
          return isHorizontal;
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_event, { dx, dy }) => {
          const currentTab = activeTabRef.current;
          setTimeout(() => {
            swipeInProgressRef.current = false;
          }, 300);
          if (Math.abs(dx) < 50 || Math.abs(dx) <= Math.abs(dy)) {
            return;
          }

          if (dx < 0 && currentTab === "home") {
            router.navigate("/(drawer)/(tabs)/(main)/explore");
          } else if (dx > 0 && currentTab === "explore") {
            router.navigate("/(drawer)/(tabs)/(main)/home");
          }
        },
        onPanResponderTerminate: () => {
          swipeInProgressRef.current = false;
        },
      }),
    );
  }, [router]);

  return (
    <TabSwipeContext.Provider value={swipeInProgressRef}>
      <View
        {...(swipeResponder ? swipeResponder.panHandlers : {})}
        style={{ flex: 1 }}
        collapsable={false}
      >
        <Tabs
          screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: "#05a31dff",
            tabBarInactiveTintColor: "#888",
            tabBarStyle: { backgroundColor: "#1a1a1a" },
            tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
            tabBarShowIcon: true,
            tabBarShowLabel: true,
          }}
        >
          <Tabs.Screen
            name="home"
            options={{
              title: "Chats",
              tabBarBadge:
                unreadChats > 0
                  ? unreadChats > 99
                    ? "99+"
                    : unreadChats
                  : undefined,
              tabBarBadgeStyle: {
                backgroundColor: "#e53935",
                color: "#fff",
                fontSize: 10,
              },
              tabBarIcon: ({ color }) => <Home size={22} color={color} />,
            }}
          />
          <Tabs.Screen
            name="explore"
            options={{
              title: "Videos",
              lazy: true,
              tabBarIcon: ({ color }) => <Play size={22} color={color} />,
            }}
          />
        </Tabs>
      </View>
    </TabSwipeContext.Provider>
  );
}
