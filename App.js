
import React, { useEffect, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  Image, StyleSheet, SafeAreaView, ActivityIndicator,
  Alert, Platform
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";

import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  onAuthStateChanged, signOut, updateProfile
} from "firebase/auth";
import {
  collection, addDoc, onSnapshot, query, orderBy,
  doc, updateDoc, arrayUnion, arrayRemove, serverTimestamp,
  getDoc, setDoc, limit
} from "firebase/firestore";
import {
  ref, uploadBytes, getDownloadURL
} from "firebase/storage";
import { httpsCallable } from "firebase/functions";
import { auth, db, storage, functions, firebaseReady } from "./firebase";

const C = {
  bg: "#090B16", panel: "#12172A", panel2: "#1A2140",
  purple: "#9B72FF", blue: "#4D9CFF", white: "#F7F7FF",
  muted: "#929BB8", line: "#252D4B", pink: "#FF6DAE"
};

const showError = (e) => {
  const msg = e?.message || "Something went wrong";
  if (Platform.OS === "web") window.alert(msg);
  else Alert.alert("PixelGram", msg);
};

function Button({ title, onPress, secondary = false, disabled = false }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[styles.button, secondary && styles.secondary, disabled && { opacity: 0.5 }]}
    >
      <Text style={styles.buttonText}>{title}</Text>
    </TouchableOpacity>
  );
}

function AuthScreen() {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!firebaseReady) {
      showError({ message: "Firebase config missing. Pehle .env file configure karo." });
      return;
    }
    if (!email.trim() || password.length < 6) {
      showError({ message: "Email enter karo aur password kam az kam 6 characters ka rakho." });
      return;
    }
    if (mode === "signup" && !username.trim()) {
      showError({ message: "Username enter karo." });
      return;
    }

    setBusy(true);
    try {
      let credential;
      if (mode === "signup") {
        credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(credential.user, { displayName: username.trim() });
        await setDoc(doc(db, "users", credential.user.uid), {
          uid: credential.user.uid,
          username: username.trim(),
          email: email.trim().toLowerCase(),
          bio: "Welcome to my PixelGram ✨",
          photoURL: "",
          followers: [],
          following: [],
          createdAt: serverTimestamp()
        });
      } else {
        credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      }

      const deviceId = await getDeviceId();
      const claim = httpsCallable(functions, "claimDevice");
      await claim({ deviceId });
    } catch (e) {
      if (auth.currentUser && e.code !== "auth/email-already-in-use") {
        try { await signOut(auth); } catch {}
      }
      showError({
        message: e.code === "functions/already-exists"
          ? "Is device par pehle hi PixelGram account register hai."
          : e.message
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.authWrap}>
      <View style={styles.glowOne} />
      <View style={styles.glowTwo} />
      <Text style={styles.logo}>pixel<Text style={{ color: C.purple }}>gram</Text></Text>
      <Text style={styles.tagline}>Your moments. Your universe.</Text>
      <View style={styles.authCard}>
        <Text style={styles.heading}>{mode === "login" ? "Welcome back" : "Create account"}</Text>
        <Text style={styles.sub}>Share your world with PixelGram</Text>
        {mode === "signup" && (
          <TextInput
            style={styles.input}
            placeholder="Username"
            placeholderTextColor={C.muted}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
          />
        )}
        <TextInput
          style={styles.input}
          placeholder="Email address"
          placeholderTextColor={C.muted}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <TextInput
          style={styles.input}
          placeholder="Password (minimum 6 characters)"
          placeholderTextColor={C.muted}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />
        <Button title={busy ? "Please wait..." : mode === "login" ? "Log In" : "Sign Up"} onPress={submit} disabled={busy} />
        <TouchableOpacity onPress={() => setMode(mode === "login" ? "signup" : "login")}>
          <Text style={styles.switchText}>
            {mode === "login" ? "New here? Create an account" : "Already registered? Log in"}
          </Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.footer}>A little space to be yourself ✦</Text>
    </SafeAreaView>
  );
}

async function getDeviceId() {
  let id = await AsyncStorage.getItem("pixelgram_device_id");
  if (!id) {
    id = Crypto.randomUUID();
    await AsyncStorage.setItem("pixelgram_device_id", id);
  }
  return id;
}

function AppContent({ user }) {
  const [tab, setTab] = useState("Home");
  const [posts, setPosts] = useState([]);
  const [profile, setProfile] = useState(null);
  const [search, setSearch] = useState("");
  const [caption, setCaption] = useState("");
  const [selectedImage, setSelectedImage] = useState(null);
  const [commentText, setCommentText] = useState({});
  const [commentPost, setCommentPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const q = query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(60));
    return onSnapshot(q, snap => {
      setPosts(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, showError);
  }, []);

  useEffect(() => {
    return onSnapshot(doc(db, "users", user.uid), snap => {
      if (snap.exists()) setProfile(snap.data());
    });
  }, [user.uid]);

  useEffect(() => {
    if (!commentPost) return;
    const q = query(collection(db, "posts", commentPost.id, "comments"), orderBy("createdAt", "asc"));
    return onSnapshot(q, snap => {
      setComments(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });
  }, [commentPost?.id]);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      quality: 0.85
    });
    if (!result.canceled) setSelectedImage(result.assets[0].uri);
  };

  const createPost = async () => {
    if (!selectedImage) return showError({ message: "Pehle image select karo." });
    setBusy(true);
    try {
      const response = await fetch(selectedImage);
      const blob = await response.blob();
      const path = `posts/${user.uid}/${Date.now()}.jpg`;
      const storageRef = ref(storage, path);
      await uploadBytes(storageRef, blob, { contentType: "image/jpeg" });
      const imageUrl = await getDownloadURL(storageRef);
      await addDoc(collection(db, "posts"), {
        uid: user.uid,
        username: profile?.username || user.displayName || "PixelGram User",
        userPhoto: profile?.photoURL || "",
        imageUrl,
        caption: caption.trim(),
        likes: [],
        createdAt: serverTimestamp()
      });
      setCaption("");
      setSelectedImage(null);
      setTab("Home");
    } catch (e) { showError(e); }
    finally { setBusy(false); }
  };

  const toggleLike = async (post) => {
    const postRef = doc(db, "posts", post.id);
    const liked = (post.likes || []).includes(user.uid);
    await updateDoc(postRef, { likes: liked ? arrayRemove(user.uid) : arrayUnion(user.uid) });
  };

  const sendComment = async (post) => {
    const message = (commentText[post.id] || "").trim();
    if (!message) return;
    await addDoc(collection(db, "posts", post.id, "comments"), {
      uid: user.uid,
      username: profile?.username || user.displayName || "User",
      text: message,
      createdAt: serverTimestamp()
    });
    setCommentText(old => ({ ...old, [post.id]: "" }));
  };

  const followUser = async (targetUid) => {
    if (targetUid === user.uid) return;
    const meRef = doc(db, "users", user.uid);
    const themRef = doc(db, "users", targetUid);
    const me = await getDoc(meRef);
    const them = await getDoc(themRef);
    if (!me.exists() || !them.exists()) return;
    const following = me.data().following || [];
    const already = following.includes(targetUid);
    await updateDoc(meRef, { following: already ? arrayRemove(targetUid) : arrayUnion(targetUid) });
    await updateDoc(themRef, { followers: already ? arrayRemove(user.uid) : arrayUnion(user.uid) });
  };

  const postCard = (post) => {
    const liked = (post.likes || []).includes(user.uid);
    return (
      <View key={post.id} style={styles.postCard}>
        <View style={styles.postHeader}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{(post.username || "P")[0].toUpperCase()}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.username}>{post.username || "PixelGram User"}</Text>
            <Text style={styles.smallMuted}>PixelGram community</Text>
          </View>
          <Text style={styles.dots}>•••</Text>
        </View>
        <Image source={{ uri: post.imageUrl }} style={styles.postImage} resizeMode="cover" />
        <View style={styles.postActions}>
          <TouchableOpacity onPress={() => toggleLike(post)}>
            <Text style={[styles.actionText, liked && { color: C.pink }]}>{liked ? "♥" : "♡"}  Like</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setCommentPost(post)}>
            <Text style={styles.actionText}>◯  Comment</Text>
          </TouchableOpacity>
          <Text style={styles.actionText}>↗  Share</Text>
        </View>
        <Text style={styles.likeCount}>{(post.likes || []).length} likes</Text>
        {!!post.caption && <Text style={styles.caption}><Text style={styles.username}>{post.username} </Text>{post.caption}</Text>}
      </View>
    );
  };

  const renderHome = () => (
    <ScrollView showsVerticalScrollIndicator={false}>
      <View style={styles.storyStrip}>
        <View style={styles.storyCircle}><Text style={styles.storyPlus}>＋</Text></View>
        <Text style={styles.storyLabel}>Your story</Text>
        <View style={styles.storyCircle}><Text style={styles.storyEmoji}>✨</Text></View>
        <Text style={styles.storyLabel}>Discover</Text>
        <View style={styles.storyCircle}><Text style={styles.storyEmoji}>🌙</Text></View>
        <Text style={styles.storyLabel}>Moments</Text>
      </View>
      {posts.length ? posts.map(postCard) : <Text style={styles.empty}>No posts yet. Be the first to share a moment ✨</Text>}
    </ScrollView>
  );

  const renderSearch = () => (
    <View style={{ flex: 1 }}>
      <TextInput style={styles.input} placeholder="Search usernames..." placeholderTextColor={C.muted}
        value={search} onChangeText={setSearch} />
      <ScrollView>
        <Text style={styles.sectionTitle}>Explore posts</Text>
        {posts.filter(p => (p.username || "").toLowerCase().includes(search.toLowerCase()) ||
          (p.caption || "").toLowerCase().includes(search.toLowerCase())).map(postCard)}
      </ScrollView>
    </View>
  );

  const renderCreate = () => (
    <ScrollView contentContainerStyle={styles.createPage}>
      <Text style={styles.heading}>Create a moment</Text>
      <Text style={styles.sub}>Share something worth remembering.</Text>
      <TouchableOpacity style={styles.imagePicker} onPress={pickImage}>
        {selectedImage ? <Image source={{ uri: selectedImage }} style={styles.preview} /> :
          <><Text style={styles.pickerIcon}>＋</Text><Text style={styles.username}>Choose a photo</Text><Text style={styles.smallMuted}>Select from your device</Text></>}
      </TouchableOpacity>
      <TextInput style={[styles.input, { height: 100, textAlignVertical: "top" }]}
        placeholder="Write a caption..." placeholderTextColor={C.muted}
        value={caption} onChangeText={setCaption} multiline />
      <Button title={busy ? "Uploading..." : "Share post"} onPress={createPost} disabled={busy} />
    </ScrollView>
  );

  const renderReels = () => (
    <View style={styles.centerPage}>
      <Text style={{ fontSize: 48 }}>▶</Text>
      <Text style={styles.heading}>Pixel Reels</Text>
      <Text style={styles.sub}>Short videos are coming in the next feature update.</Text>
    </View>
  );

  const renderProfile = () => (
    <ScrollView contentContainerStyle={styles.profilePage}>
      <View style={styles.bigAvatar}><Text style={{ color: C.white, fontSize: 34 }}>{(profile?.username || "P")[0].toUpperCase()}</Text></View>
      <Text style={styles.heading}>{profile?.username || user.displayName || "Your profile"}</Text>
      <Text style={styles.sub}>{profile?.bio || "Welcome to PixelGram"}</Text>
      <View style={styles.stats}>
        <Text style={styles.stat}>{posts.filter(p => p.uid === user.uid).length}{"\n"}Posts</Text>
        <Text style={styles.stat}>{(profile?.followers || []).length}{"\n"}Followers</Text>
        <Text style={styles.stat}>{(profile?.following || []).length}{"\n"}Following</Text>
      </View>
      <Button title="Log Out" secondary onPress={() => signOut(auth)} />
      <Text style={styles.sectionTitle}>Your posts</Text>
      {posts.filter(p => p.uid === user.uid).map(postCard)}
    </ScrollView>
  );

  const tabs = ["Home", "Search", "Create", "Reels", "Profile"];
  const icons = { Home: "⌂", Search: "⌕", Create: "＋", Reels: "▷", Profile: "◉" };

  return (
    <SafeAreaView style={styles.app}>
      <View style={styles.topBar}>
        <Text style={styles.logoSmall}>pixel<Text style={{ color: C.purple }}>gram</Text></Text>
        <Text style={styles.topRight}>✦  {profile?.username || "Welcome"}</Text>
      </View>
      <View style={{ flex: 1 }}>
        {tab === "Home" && renderHome()}
        {tab === "Search" && renderSearch()}
        {tab === "Create" && renderCreate()}
        {tab === "Reels" && renderReels()}
        {tab === "Profile" && renderProfile()}
      </View>
      <View style={styles.nav}>
        {tabs.map(t => (
          <TouchableOpacity key={t} onPress={() => setTab(t)} style={styles.navItem}>
            <Text style={[styles.navIcon, tab === t && { color: C.purple }]}>{icons[t]}</Text>
            <Text style={[styles.navLabel, tab === t && { color: C.white }]}>{t}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {commentPost && (
        <View style={styles.modalShade}>
          <View style={styles.commentModal}>
            <View style={styles.modalTop}>
              <Text style={styles.heading}>Comments</Text>
              <TouchableOpacity onPress={() => setCommentPost(null)}><Text style={styles.close}>✕</Text></TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 260 }}>
              {comments.map(c => <Text key={c.id} style={styles.comment}><Text style={styles.username}>{c.username} </Text>{c.text}</Text>)}
              {!comments.length && <Text style={styles.empty}>No comments yet.</Text>}
            </ScrollView>
            <View style={styles.commentRow}>
              <TextInput style={[styles.input, { flex: 1, marginBottom: 0 }]}
                placeholder="Add a comment..." placeholderTextColor={C.muted}
                value={commentText[commentPost.id] || ""}
                onChangeText={v => setCommentText(old => ({ ...old, [commentPost.id]: v }))} />
              <TouchableOpacity onPress={() => sendComment(commentPost)}><Text style={styles.send}>Send</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

export default function App() {
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    if (!firebaseReady) { setUser(null); return; }
    return onAuthStateChanged(auth, setUser);
  }, []);

  if (user === undefined) {
    return <View style={styles.loading}><ActivityIndicator size="large" color={C.purple} /></View>;
  }
  return user ? <AppContent user={user} /> : <AuthScreen />;
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: C.bg, paddingTop: Platform.OS === "web" ? 8 : 0 },
  loading: { flex: 1, backgroundColor: C.bg, justifyContent: "center", alignItems: "center" },
  authWrap: { flex: 1, minHeight: "100%", backgroundColor: C.bg, justifyContent: "center", alignItems: "center", padding: 22, overflow: "hidden" },
  glowOne: { position: "absolute", width: 260, height: 260, borderRadius: 130, backgroundColor: "#30205B", opacity: 0.35, top: -80, right: -90 },
  glowTwo: { position: "absolute", width: 240, height: 240, borderRadius: 120, backgroundColor: "#123B6C", opacity: 0.3, bottom: -90, left: -80 },
  logo: { fontSize: 42, fontWeight: "900", color: C.white, letterSpacing: -2 },
  logoSmall: { fontSize: 25, fontWeight: "900", color: C.white, letterSpacing: -1 },
  tagline: { color: C.muted, marginTop: 6, marginBottom: 28 },
  authCard: { width: "100%", maxWidth: 420, backgroundColor: C.panel, borderRadius: 25, padding: 23, borderWidth: 1, borderColor: C.line },
  heading: { fontSize: 25, fontWeight: "800", color: C.white, marginBottom: 8 },
  sub: { color: C.muted, marginBottom: 22, lineHeight: 21 },
  input: { backgroundColor: C.panel2, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 15, color: C.white, marginBottom: 13, minHeight: 50 },
  button: { backgroundColor: C.purple, borderRadius: 14, padding: 16, alignItems: "center", marginTop: 7 },
  secondary: { backgroundColor: C.panel2, borderWidth: 1, borderColor: C.line },
  buttonText: { color: C.white, fontWeight: "800", fontSize: 15 },
  switchText: { color: C.blue, textAlign: "center", marginTop: 20, fontWeight: "700" },
  footer: { color: C.muted, marginTop: 25 },
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 17, paddingVertical: 12, borderBottomWidth: 1, borderColor: C.line },
  topRight: { color: C.muted, fontSize: 12 },
  storyStrip: { flexDirection: "row", alignItems: "center", gap: 10, padding: 15, borderBottomWidth: 1, borderColor: C.line },
  storyCircle: { width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: C.purple, backgroundColor: C.panel2, justifyContent: "center", alignItems: "center" },
  storyPlus: { color: C.white, fontSize: 27 },
  storyEmoji: { fontSize: 23 },
  storyLabel: { color: C.muted, fontSize: 10, marginRight: 5 },
  postCard: { backgroundColor: C.panel, marginHorizontal: 10, marginTop: 13, borderRadius: 18, overflow: "hidden", borderWidth: 1, borderColor: C.line },
  postHeader: { flexDirection: "row", alignItems: "center", padding: 13, gap: 10 },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.purple, justifyContent: "center", alignItems: "center" },
  avatarText: { color: C.white, fontWeight: "800" },
  username: { color: C.white, fontWeight: "800" },
  smallMuted: { color: C.muted, fontSize: 11, marginTop: 3 },
  dots: { color: C.muted, fontSize: 19 },
  postImage: { width: "100%", height: 330, backgroundColor: C.panel2 },
  postActions: { flexDirection: "row", gap: 22, paddingHorizontal: 14, paddingTop: 13 },
  actionText: { color: C.white, fontSize: 14, fontWeight: "600" },
  likeCount: { color: C.white, fontWeight: "800", paddingHorizontal: 14, paddingTop: 8 },
  caption: { color: C.white, padding: 14, paddingTop: 6, lineHeight: 20 },
  empty: { color: C.muted, textAlign: "center", padding: 30, lineHeight: 22 },
  nav: { flexDirection: "row", justifyContent: "space-around", backgroundColor: C.panel, borderTopWidth: 1, borderColor: C.line, paddingTop: 9, paddingBottom: Platform.OS === "web" ? 9 : 18 },
  navItem: { alignItems: "center", minWidth: 55 },
  navIcon: { color: C.muted, fontSize: 24 },
  navLabel: { color: C.muted, fontSize: 10, marginTop: 3 },
  createPage: { padding: 18, gap: 12 },
  imagePicker: { height: 240, borderRadius: 20, borderWidth: 1, borderColor: C.purple, borderStyle: "dashed", backgroundColor: C.panel, justifyContent: "center", alignItems: "center", overflow: "hidden" },
  pickerIcon: { fontSize: 42, color: C.purple },
  preview: { width: "100%", height: "100%" },
  centerPage: { flex: 1, alignItems: "center", justifyContent: "center", padding: 30 },
  profilePage: { alignItems: "center", padding: 20 },
  bigAvatar: { width: 90, height: 90, borderRadius: 45, backgroundColor: C.purple, justifyContent: "center", alignItems: "center", marginBottom: 14 },
  stats: { flexDirection: "row", justifyContent: "space-around", width: "100%", backgroundColor: C.panel, padding: 18, borderRadius: 16, marginBottom: 20 },
  stat: { color: C.white, textAlign: "center", lineHeight: 25, fontWeight: "700" },
  sectionTitle: { color: C.white, fontSize: 18, fontWeight: "800", padding: 15 },
  modalShade: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: "#000B", justifyContent: "flex-end" },
  commentModal: { backgroundColor: C.panel, borderTopLeftRadius: 25, borderTopRightRadius: 25, padding: 18, minHeight: 330, borderWidth: 1, borderColor: C.line },
  modalTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  close: { color: C.white, fontSize: 22, padding: 5 },
  comment: { color: C.white, paddingVertical: 9, lineHeight: 20 },
  commentRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 },
  send: { color: C.blue, fontWeight: "800", padding: 8 }
});
