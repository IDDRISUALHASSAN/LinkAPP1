import Constants from "expo-constants";
import * as ContactsAPI from "expo-contacts/legacy";
import { getLocales } from "expo-localization";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { normalizePhoneNumber } from "../../../services/phoneUtils";

export default function Contacts() {
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const API_URL = Constants.expoConfig.extra.API_URL;

  const getContacts = async () => {
    try {
      const { status } = await ContactsAPI.requestPermissionsAsync();
      if (status !== "granted") {
        alert("Permission to access contacts is required!");
        return;
      }

      const { data } = await ContactsAPI.getContactsAsync({
        fields: [ContactsAPI.Fields.PhoneNumbers],
      });

      if (data.length === 0) {
        alert("No contacts found on device!");
        return;
      }

      const countryCode = getLocales()[0]?.regionCode || "GH";

      // Normalize to E.164, but also keep raw digits as a fallback so the
      // backend can match users whose stored numbers were never normalized.
      const seen = new Set();
      const phoneNumbers = data
        .flatMap((c) => {
          const raw = (c.phoneNumbers || []).map((p) => p.number);
          const normalized = raw.map((n) =>
            normalizePhoneNumber(n, countryCode),
          );
          return [...normalized, ...raw];
        })
        .filter((num) => {
          if (!num) return false;
          const key = num.replace(/\D/g, "");
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        });

      if (phoneNumbers.length === 0) {
        alert(
          "None of your contacts' phone numbers could be read. They may be stored without numbers.",
        );
        return;
      }

      //  Send to backend
      const response = await fetch(`${API_URL}/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumbers, countryCode }),
      });

      if (!response.ok) {
        throw new Error(`Server responded with ${response.status}`);
      }

      const result = await response.json();
      console.log("Backend response:", result);

      if (result.success) {
        setContacts(result.users);
      } else {
        alert(result.message || "No registered contacts found");
        setContacts([]);
      }
    } catch (error) {
      console.error("Error fetching contacts:", error);
      alert(
        `Could not load contacts: ${error.message || "unknown error"}`,
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const loadContacts = async () => {
      await getContacts();
    };

    void loadContacts();
  }, []);

  const getProfileImage = (contact) => {
    if (
      contact.profilePic &&
      typeof contact.profilePic === "string" &&
      contact.profilePic.startsWith("http")
    ) {
      return { uri: contact.profilePic };
    } else {
      return require("../../../assets/images/profile.png");
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Contacts Using LinkApp</Text>

      {loading ? (
        <ActivityIndicator
          size="large"
          color="#05a31dff"
          style={{ marginTop: 20 }}
        />
      ) : (
        <ScrollView style={styles.scroll}>
          {contacts.length === 0 ? (
            <Text style={styles.emptyText}>No registered contacts found.</Text>
          ) : (
            contacts.map((contact, index) => (
              <TouchableOpacity
                key={index}
                style={styles.card}
                onPress={() =>
                  router.push({
                    pathname: "/(drawer)/contacts/chat",
                    params: {
                      receiverId: contact.PhoneNumber,
                      receiverName: contact.name,
                      profilePic: contact.profilePic,
                    },
                  })
                }
              >
                <Image
                  source={getProfileImage(contact)}
                  style={styles.avatar}
                />
                <View style={styles.info}>
                  <Text style={styles.name}>{contact.name}</Text>
                  <Text style={styles.phone}>{contact.PhoneNumber}</Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 40, backgroundColor: "#fff" },
  title: {
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 10,
    textAlign: "center",
  },
  scroll: { paddingHorizontal: 15 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f9f9f9",
    padding: 12,
    borderRadius: 10,
    marginBottom: 10,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 2,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 15,
    backgroundColor: "#ddd",
  },
  info: { flex: 1 },
  name: { fontSize: 17, fontWeight: "600", color: "#222" },
  phone: { fontSize: 14, color: "gray", marginTop: 3 },
  emptyText: {
    textAlign: "center",
    color: "gray",
    marginTop: 30,
    fontSize: 16,
  },
});
