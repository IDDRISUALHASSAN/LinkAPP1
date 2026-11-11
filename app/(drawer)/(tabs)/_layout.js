import { Tabs } from "expo-router";
import { Home, Play } from "lucide-react-native";
import { useUnreadChats } from "../../../services/chatUnread";

export default function TabLayout() {
  const unreadChats = useUnreadChats();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#05a31dff",
        tabBarInactiveTintColor: "#888",
        tabBarStyle: { backgroundColor: "#1a1a1a" },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Chats",
          tabBarBadge:
            unreadChats > 0 ? (unreadChats > 99 ? "99+" : unreadChats) : undefined,
          tabBarBadgeStyle: {
            backgroundColor: "#e53935",
            color: "#fff",
            fontSize: 10,
          },
          tabBarIcon: ({ color, size }) => (
            <Home size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: "Videos",
          tabBarIcon: ({ color, size }) => (
            <Play size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
