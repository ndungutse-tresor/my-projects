// filepath: screens/LoginScreen.js
import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, Linking, Platform,
  ScrollView, useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Lamp from '../components/Lamp';
import { loginUser, registerUser, signInWithGoogle, getCurrentUser, logoutUser } from '../utils/Storage';
import { supabase } from '../utils/supabase';
import { notify } from '../utils/ui';

// Accent palette the lamp cord cycles through. glow drives the lamp + accents;
// button is the gradient for the primary action; dot is the status indicator.
const THEMES = [
  { glow: '#34d399', button: ['#10b981', '#059669'], dot: '#34d399' }, // emerald
  { glow: '#2dd4bf', button: ['#14b8a6', '#0d9488'], dot: '#2dd4bf' }, // teal
  { glow: '#fb7185', button: ['#f43f5e', '#e11d48'], dot: '#fb7185' }, // rose
  { glow: '#fbbf24', button: ['#f59e0b', '#d97706'], dot: '#fbbf24' }, // amber
  { glow: '#a78bfa', button: ['#8b5cf6', '#7c3aed'], dot: '#a78bfa' }, // violet
];

export default function LoginScreen({ navigation }) {
  const { width } = useWindowDimensions();
  const isWide = width >= 900;

  const [themeIndex, setThemeIndex] = useState(0);
  const theme = THEMES[themeIndex];
  const cycleTheme = () => setThemeIndex((i) => (i + 1) % THEMES.length);

  const [tab, setTab] = useState('login'); // 'login' | 'signup'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  // If a saved session exists we DON'T jump straight in — we surface it here so
  // the user can choose to continue or sign in as someone else.
  const [existingUser, setExistingUser] = useState(null);

  const routeForUser = (user) => {
    if (!user) return;
    if (user.isAdmin) navigation.replace('Admin');
    else if (!user.studentId || !user.firstName) navigation.replace('Profile', { user });
    else if (!user.isBiometricEnrolled) navigation.replace('BiometricEnrollment', { user });
    else navigation.replace('Home', { user });
  };

  useEffect(() => {
    let active = true;
    // On load, note any existing session but stay on this screen (let them pick).
    (async () => {
      const user = await getCurrentUser();
      if (active) setExistingUser(user || null);
    })();
    // Only a genuinely NEW sign-in (e.g. returning from Google) routes onward.
    const { data: sub } = supabase.auth.onAuthStateChange(async (event) => {
      if (event === 'SIGNED_IN') {
        const user = await getCurrentUser();
        if (active && user) routeForUser(user);
      }
    });
    return () => {
      active = false;
      sub?.subscription?.unsubscribe?.();
    };
  }, []);

  const useDifferentAccount = async () => {
    await logoutUser();
    setExistingUser(null);
  };

  const handleGoogle = async () => {
    setGoogleLoading(true);
    try {
      const result = await signInWithGoogle();
      if (!result.success) {
        const msg = /not enabled|unsupported provider|provider is not/i.test(result.message || '')
          ? 'Gmail sign-in isn\'t turned on yet. For now, use your university email & password below.'
          : (result.message || 'Please try again.');
        notify('Gmail sign-in', msg);
      } else if (Platform.OS !== 'web' && result.url) {
        await Linking.openURL(result.url);
      }
    } catch (e) {
      notify('Gmail sign-in', 'Could not start Gmail sign-in.');
    }
    setGoogleLoading(false);
  };

  const handleLogin = async () => {
    if (!email || !password) { notify('Missing details', 'Enter your email and password.'); return; }
    setLoading(true);
    try {
      const result = await loginUser(email, password);
      if (result.success) routeForUser(result.user);
      else notify('Login failed', result.message);
    } catch (e) {
      notify('Error', 'Something went wrong');
    }
    setLoading(false);
  };

  const handleSignup = async () => {
    if (!name.trim() || !email || !password) { notify('Missing details', 'Enter your name, email and password.'); return; }
    if (password.length < 8) { notify('Weak password', 'Use at least 8 characters, including an uppercase letter, a lowercase letter, and a number.'); return; }
    const [firstName, ...rest] = name.trim().split(' ');
    setLoading(true);
    try {
      const result = await registerUser({
        email, password,
        firstName, lastName: rest.join(' '),
        studentId: '', department: '', yearOfStudy: '', phone: '',
      });
      if (result.success) routeForUser(result.user); // incomplete profile -> Profile screen
      else notify('Could not sign up', result.message);
    } catch (e) {
      notify('Error', 'Something went wrong');
    }
    setLoading(false);
  };

  const isLogin = tab === 'login';

  const Card = (
    <View style={styles.card}>
      <View style={styles.spaceRow}>
        <Text style={styles.spaceLabel}>YOUR SPACE</Text>
        <View style={[styles.dot, { backgroundColor: theme.dot, shadowColor: theme.dot }]} />
      </View>

      <Text style={styles.title}>{isLogin ? 'Welcome' : 'Sign Up'}</Text>
      <Text style={styles.subtitle}>
        {isLogin ? 'Log in to continue to your account' : 'Create an account to get started'}
      </Text>

      {existingUser && (
        <View style={styles.resumeBox}>
          <Text style={styles.resumeLabel}>You're already signed in as</Text>
          <Text style={styles.resumeWho}>
            {existingUser.firstName ? `${existingUser.firstName} ${existingUser.lastName || ''}`.trim() : existingUser.email}
            {existingUser.isAdmin ? '  ·  Admin' : ''}
          </Text>
          <View style={styles.resumeRow}>
            <TouchableOpacity
              style={[styles.resumeContinue, { backgroundColor: theme.glow }]}
              onPress={() => routeForUser(existingUser)}
              activeOpacity={0.9}
            >
              <Text style={styles.resumeContinueText}>Continue</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.resumeSwitch} onPress={useDifferentAccount} activeOpacity={0.8}>
              <Text style={styles.resumeSwitchText}>Use a different account</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Tabs */}
      <View style={styles.tabs}>
        <TouchableOpacity onPress={() => setTab('login')} style={styles.tab}>
          <Text style={[styles.tabText, isLogin && styles.tabTextActive]}>Login</Text>
          {isLogin && <View style={[styles.tabUnderline, { backgroundColor: theme.glow }]} />}
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setTab('signup')} style={styles.tab}>
          <Text style={[styles.tabText, !isLogin && styles.tabTextActive]}>Sign Up</Text>
          {!isLogin && <View style={[styles.tabUnderline, { backgroundColor: theme.glow }]} />}
        </TouchableOpacity>
      </View>

      {!isLogin && (
        <Field label="Name" icon="👤" placeholder="Your name" value={name} onChangeText={setName} />
      )}
      <Field label="Email" icon="✉" placeholder="Enter your email" value={email} onChangeText={setEmail}
        keyboardType="email-address" autoCapitalize="none" />
      <Field label="Password" icon="🔒" placeholder={isLogin ? 'Enter password' : 'Create password'}
        value={password} onChangeText={setPassword} secureTextEntry />

      {isLogin && (
        <View style={styles.rowBetween}>
          <Text style={styles.remember}>Remember me</Text>
          <Text style={[styles.forgot, { color: theme.glow }]}>Forgot?</Text>
        </View>
      )}

      <TouchableOpacity
        activeOpacity={0.9}
        onPress={isLogin ? handleLogin : handleSignup}
        disabled={loading}
        style={styles.primaryWrap}
      >
        <LinearGradient
          colors={theme.button}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.primary, loading && styles.disabled]}
        >
          <Text style={styles.primaryText}>
            {loading ? 'Please wait…' : isLogin ? 'Log In' : 'Create Account'}
          </Text>
        </LinearGradient>
      </TouchableOpacity>

      <Text style={styles.orText}>OR CONTINUE WITH</Text>

      <TouchableOpacity style={styles.gmailBtn} onPress={handleGoogle} disabled={googleLoading} activeOpacity={0.85}>
        <View style={styles.gmailG}><Text style={styles.gmailGText}>G</Text></View>
        <Text style={styles.gmailText}>{googleLoading ? 'Opening Gmail…' : 'Continue with Gmail'}</Text>
      </TouchableOpacity>
    </View>
  );

  const LampSide = (
    <View style={styles.lampSide}>
      <Text style={[styles.lampName, { color: theme.glow }]}>Hafi Yawe</Text>
      <Text style={styles.lampTag}>UNIVERSITY ATTENDANCE</Text>
      <Lamp glow={theme.glow} onPull={cycleTheme} />
      <Text style={styles.pullHint}>Pull the cord to change the mood</Text>
    </View>
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, isWide && styles.contentWide]}>
      {LampSide}
      {Card}
    </ScrollView>
  );
}

function Field({ label, icon, ...props }) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.inputRow}>
        <Text style={styles.inputIcon}>{icon}</Text>
        <TextInput style={styles.input} placeholderTextColor="#6b7280" {...props} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#070708' },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  contentWide: { flexDirection: 'row', gap: 40 },

  lampSide: { alignItems: 'center', marginBottom: 10 },
  lampName: { fontSize: 26, fontWeight: '800', letterSpacing: 1 },
  lampTag: { fontSize: 11, color: '#6b7280', letterSpacing: 3, marginTop: 2, marginBottom: 6 },
  pullHint: { color: '#4b5563', fontSize: 12, marginTop: 4 },

  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#121214',
    borderRadius: 22,
    padding: 24,
    borderWidth: 1,
    borderColor: '#1f1f23',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 10,
  },
  spaceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  spaceLabel: { color: '#8b8b93', fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  dot: { width: 8, height: 8, borderRadius: 4, shadowOpacity: 1, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  title: { color: '#f5f5f7', fontSize: 30, fontWeight: '800', marginTop: 12 },
  subtitle: { color: '#8b8b93', fontSize: 13, marginTop: 4, marginBottom: 18 },

  resumeBox: {
    backgroundColor: '#0c0c0e',
    borderWidth: 1,
    borderColor: '#26262b',
    borderRadius: 14,
    padding: 14,
    marginBottom: 18,
  },
  resumeLabel: { color: '#8b8b93', fontSize: 12 },
  resumeWho: { color: '#f5f5f7', fontSize: 16, fontWeight: '700', marginTop: 2, marginBottom: 12 },
  resumeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  resumeContinue: { paddingVertical: 10, paddingHorizontal: 20, borderRadius: 10 },
  resumeContinueText: { color: '#07120d', fontSize: 14, fontWeight: '800' },
  resumeSwitch: { paddingVertical: 10 },
  resumeSwitchText: { color: '#9ca3af', fontSize: 13, fontWeight: '600' },

  tabs: { flexDirection: 'row', gap: 22, marginBottom: 18 },
  tab: { alignItems: 'center' },
  tabText: { color: '#6b7280', fontSize: 15, fontWeight: '600', paddingBottom: 6 },
  tabTextActive: { color: '#f5f5f7' },
  tabUnderline: { height: 2, width: '100%', borderRadius: 2 },

  fieldWrap: { marginBottom: 14 },
  fieldLabel: { color: '#b4b4bb', fontSize: 12, fontWeight: '600', marginBottom: 6 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0c0c0e',
    borderWidth: 1,
    borderColor: '#26262b',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  inputIcon: { fontSize: 14, color: '#6b7280', marginRight: 8 },
  input: { flex: 1, paddingVertical: 12, fontSize: 15, color: '#f5f5f7' },

  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2, marginBottom: 6 },
  remember: { color: '#9ca3af', fontSize: 13 },
  forgot: { fontSize: 13, fontWeight: '700' },

  primaryWrap: { marginTop: 14, borderRadius: 12, overflow: 'hidden' },
  primary: { paddingVertical: 15, alignItems: 'center', borderRadius: 12 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  disabled: { opacity: 0.7 },

  orText: { color: '#6b7280', fontSize: 11, fontWeight: '700', letterSpacing: 1.5, textAlign: 'center', marginTop: 20, marginBottom: 14 },
  gmailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1a1a1e',
    borderWidth: 1,
    borderColor: '#26262b',
    borderRadius: 12,
    paddingVertical: 13,
  },
  gmailG: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  gmailGText: { color: '#4285F4', fontSize: 15, fontWeight: '900' },
  gmailText: { color: '#e5e7eb', fontSize: 15, fontWeight: '700' },
});
