// filepath: screens/RegisterScreen.js
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { registerUser } from '../utils/Storage';
import { notify } from '../utils/ui';

// Defined at module scope so it is a stable component type — defining it inside
// RegisterScreen would remount each input on every keystroke and drop focus.
function Field({ label, required, ...props }) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>
        {label}{required ? <Text style={styles.req}> *</Text> : null}
      </Text>
      <TextInput style={styles.input} placeholderTextColor="#9aa0a6" {...props} />
    </View>
  );
}

export default function RegisterScreen({ navigation }) {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    firstName: '',
    lastName: '',
    studentId: '',
    department: '',
    yearOfStudy: '',
    phone: '',
  });
  const [loading, setLoading] = useState(false);

  const updateField = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleRegister = async () => {
    if (!formData.email || !formData.password || !formData.studentId ||
        !formData.firstName || !formData.lastName) {
      notify('Error', 'Please fill in all required fields');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      notify('Error', 'Passwords do not match');
      return;
    }
    if (formData.password.length < 8) {
      notify('Weak password', 'Use at least 8 characters, including an uppercase letter, a lowercase letter, and a number.');
      return;
    }

    setLoading(true);
    try {
      const result = await registerUser({
        email: formData.email,
        password: formData.password,
        firstName: formData.firstName,
        lastName: formData.lastName,
        studentId: formData.studentId,
        department: formData.department,
        yearOfStudy: formData.yearOfStudy,
        phone: formData.phone,
        studentCardImage: null,
        biometricData: null,
      });

      if (result.success) {
        // Navigate directly (web-safe); don't trap it behind an Alert OK button.
        navigation.replace('Profile', { user: result.user });
      } else {
        notify('Could not register', result.message);
      }
    } catch (error) {
      notify('Error', 'Something went wrong');
    }
    setLoading(false);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.scrollContent}>
      {/* Brand header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>‹ Back</Text>
        </TouchableOpacity>
        <Text style={styles.brand}>Create account</Text>
        <Text style={styles.brandSub}>Join Hafi Yawe as a student</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Account details</Text>
        <Field label="Email" required placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none"
          value={formData.email} onChangeText={(v) => updateField('email', v)} />
        <Field label="Password" required placeholder="Min 8: upper, lower & number" secureTextEntry
          value={formData.password} onChangeText={(v) => updateField('password', v)} />
        <Field label="Confirm password" required placeholder="Re-enter password" secureTextEntry
          value={formData.confirmPassword} onChangeText={(v) => updateField('confirmPassword', v)} />

        <View style={styles.sectionDivider} />

        <Text style={styles.sectionTitle}>Personal information</Text>
        <View style={styles.row}>
          <View style={styles.half}>
            <Field label="First name" required placeholder="First name"
              value={formData.firstName} onChangeText={(v) => updateField('firstName', v)} />
          </View>
          <View style={styles.half}>
            <Field label="Last name" required placeholder="Last name"
              value={formData.lastName} onChangeText={(v) => updateField('lastName', v)} />
          </View>
        </View>
        <Field label="Student ID" required placeholder="e.g. UR2025001"
          value={formData.studentId} onChangeText={(v) => updateField('studentId', v)} />
        <Field label="Department" placeholder="e.g. Computer Science"
          value={formData.department} onChangeText={(v) => updateField('department', v)} />
        <View style={styles.row}>
          <View style={styles.half}>
            <Field label="Year of study" placeholder="1–5" keyboardType="numeric"
              value={formData.yearOfStudy} onChangeText={(v) => updateField('yearOfStudy', v)} />
          </View>
          <View style={styles.half}>
            <Field label="Phone" placeholder="0788…" keyboardType="phone-pad"
              value={formData.phone} onChangeText={(v) => updateField('phone', v)} />
          </View>
        </View>

        <TouchableOpacity
          style={[styles.primaryButton, loading && styles.disabled]}
          onPress={handleRegister}
          disabled={loading}
          activeOpacity={0.85}
        >
          <Text style={styles.primaryButtonText}>{loading ? 'Creating account…' : 'Create account'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.linkButton} onPress={() => navigation.goBack()}>
          <Text style={styles.linkMuted}>
            Already have an account? <Text style={styles.linkStrong}>Login</Text>
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const GREEN = '#2e9d57';

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#eef2f1' },
  scrollContent: { flexGrow: 1, paddingBottom: 40 },
  header: {
    backgroundColor: GREEN,
    paddingTop: 54,
    paddingBottom: 64,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
  },
  back: { position: 'absolute', top: 48, left: 16, padding: 8 },
  backText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  brand: { fontSize: 26, fontWeight: '800', color: '#fff', marginTop: 20, textAlign: 'center' },
  brandSub: { fontSize: 14, color: '#d7f0e0', marginTop: 4, textAlign: 'center' },
  card: {
    backgroundColor: '#fff',
    marginHorizontal: 20,
    marginTop: -40,
    borderRadius: 20,
    padding: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#1f2937', marginBottom: 14 },
  sectionDivider: { height: 1, backgroundColor: '#eef0f2', marginVertical: 18 },
  row: { flexDirection: 'row', marginHorizontal: -6 },
  half: { flex: 1, paddingHorizontal: 6 },
  fieldWrap: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6, marginLeft: 2 },
  req: { color: '#e23c3c' },
  input: {
    backgroundColor: '#f3f5f7',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#111827',
  },
  primaryButton: {
    backgroundColor: GREEN,
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
    shadowColor: GREEN,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryButtonText: { color: '#fff', fontSize: 17, fontWeight: '800' },
  disabled: { opacity: 0.6 },
  linkButton: { marginTop: 18, alignItems: 'center' },
  linkMuted: { color: '#6b7280', fontSize: 15 },
  linkStrong: { color: GREEN, fontWeight: '800' },
});
