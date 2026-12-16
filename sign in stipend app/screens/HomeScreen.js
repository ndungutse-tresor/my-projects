// filepath: screens/HomeScreen.js
import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, Image, TextInput, Platform, ScrollView } from 'react-native';
import * as Location from 'expo-location';
import * as LocalAuthentication from 'expo-local-authentication';
import { getCurrentUser, signForStipend, logoutUser, getCampusById, issueMyCheckinCode, getMySignHistory } from '../utils/Storage';
import { confirmAsync, notify } from '../utils/ui';

export default function HomeScreen({ navigation }) {
  const [user, setUser] = useState(null);
  const [location, setLocation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [signingLoc, setSigningLoc] = useState(null);
  const [myCode, setMyCode] = useState(null);
  const [myCodeExp, setMyCodeExp] = useState(null);
  const [showCode, setShowCode] = useState(false);
  const [history, setHistory] = useState([]);
  const isWeb = Platform.OS === 'web';

  // Friendly label for how a signing was verified.
  const methodLabel = (m) =>
    m === 'gps' ? 'On campus (GPS)' : m === 'checkin' ? 'Verified by admin' : m === 'code' ? 'On-site code' : m;

  useEffect(() => {
    // Reload whenever the screen regains focus (e.g. returning from the form)
    const unsubscribe = navigation.addListener('focus', loadUser);
    return unsubscribe;
  }, [navigation]);

  const loadUser = async () => {
    const currentUser = await getCurrentUser();
    setUser(currentUser);
    setHistory(await getMySignHistory());
    if (currentUser?.campusId) {
      const campus = await getCampusById(currentUser.campusId);
      setSigningLoc(
        campus && campus.latitude != null
          ? { placeName: campus.name, latitude: campus.latitude, longitude: campus.longitude, radiusMeters: campus.radiusMeters }
          : null
      );
    } else {
      setSigningLoc(null);
    }
  };

  // Read the device location, returning { latitude, longitude, accuracy, mocked }.
  const getLocation = async () => {
    let { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission denied', 'Location permission is required for signing.');
      return null;
    }
    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    setLocation(loc.coords);
    return {
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      accuracy: loc.coords.accuracy,
      // Android reports when a mock-location app is feeding fake coordinates.
      mocked: loc.mocked === true,
    };
  };

  // Mandatory fingerprint/Face ID on phones — this is how we stop someone signing
  // for another person. If the phone has no biometric set up, self-signing is NOT
  // allowed; the student must check in at the campus desk instead.
  const passBiometricGate = async () => {
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !isEnrolled) {
        notify(
          'Fingerprint required',
          'Set up a fingerprint or Face ID on this phone to sign, or check in at the campus desk using your check-in code.'
        );
        return false;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Verify your identity to sign for stipend',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });
      if (!result.success) notify('Verification failed', 'Fingerprint/Face ID did not match. Please try again.');
      return result.success;
    } catch (e) {
      return false;
    }
  };

  const finishSuccess = () => {
    setUser((prev) => ({ ...prev, hasSigned: true, signedAt: new Date().toISOString() }));
    notify('Success! 🎉', `You have successfully signed for the stipend.\n\nTime: ${new Date().toLocaleString()}\nVerified on campus (GPS + fingerprint)`);
  };

  // Phone path: fingerprint (required) + GPS. The server recomputes the distance,
  // rejects mocked/inaccurate GPS, and decides — the client only reports coords.
  const handleSignGps = async () => {
    if (user?.hasSigned) { notify('Already signed', 'You have already signed for this period.'); return; }
    if (!user?.campusId) { notify('No campus set', 'Please choose your campus in the Stipend & Transcript Form before signing.'); return; }
    setLoading(true);
    try {
      if (!(await passBiometricGate())) { setLoading(false); return; }
      const coords = await getLocation();
      if (!coords) { setLoading(false); return; }
      const result = await signForStipend({
        lat: coords.latitude,
        lng: coords.longitude,
        accuracy: coords.accuracy,
        mocked: coords.mocked,
      });
      if (result?.success) finishSuccess();
      else notify('Could not sign', result?.message || 'Please try again.');
    } catch (error) {
      notify('Error', 'Something went wrong. Please try again.');
    }
    setLoading(false);
  };

  // PC / no-phone path: generate a personal check-in code to SHOW the on-campus
  // admin. The admin matches your face to your student card, then signs you —
  // so the code is useless to anyone off campus.
  const showMyCheckinCode = async () => {
    if (user?.hasSigned) { notify('Already signed', 'You have already signed for this period.'); return; }
    if (!user?.campusId) { notify('No campus set', 'Please choose your campus in the Stipend & Transcript Form first.'); return; }
    setLoading(true);
    try {
      const res = await issueMyCheckinCode(5);
      if (res.success) { setMyCode(res.code); setMyCodeExp(res.expiresAt); setShowCode(true); }
      else notify('Could not create code', res.message || 'Please try again.');
    } catch (e) {
      notify('Error', 'Something went wrong. Please try again.');
    }
    setLoading(false);
  };

  const handleLogout = async () => {
    const ok = await confirmAsync('Logout', 'Are you sure you want to logout?', 'Logout');
    if (!ok) return;
    await logoutUser();
    navigation.replace('Login');
  };

  if (!user) {
    return (
      <View style={styles.container}>
        <Text>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
      <View style={styles.header}>
        <Text style={styles.welcomeText}>Welcome,</Text>
        <Text style={styles.nameText}>{user.firstName} {user.lastName}</Text>
      </View>

      <View style={styles.profileCard}>
        <View style={styles.avatarContainer}>
          <Text style={styles.avatarText}>
            {user.firstName?.charAt(0)}{user.lastName?.charAt(0)}
          </Text>
        </View>
        
        <View style={styles.infoContainer}>
          <Text style={styles.infoLabel}>Student ID</Text>
          <Text style={styles.infoValue}>{user.studentId}</Text>
          
          <Text style={styles.infoLabel}>Department</Text>
          <Text style={styles.infoValue}>{user.department || 'Not specified'}</Text>
          
          <Text style={styles.infoLabel}>Year</Text>
          <Text style={styles.infoValue}>{user.yearOfStudy || 'Not specified'}</Text>
        </View>
      </View>

      <View style={styles.statusCard}>
        <Text style={styles.statusTitle}>Signing Status</Text>
        
        {user.hasSigned ? (
          <View style={styles.signedStatus}>
            <Text style={styles.signedIcon}>✅</Text>
            <Text style={styles.signedText}>You have signed for this period</Text>
            <Text style={styles.signedDate}>
              Signed on: {new Date(user.signedAt).toLocaleString()}
            </Text>
          </View>
        ) : (
          <View style={styles.notSignedStatus}>
            <Text style={styles.notSignedIcon}>⏳</Text>
            <Text style={styles.notSignedText}>You haven't signed yet</Text>
            <Text style={styles.notSignedSubtext}>
              Tap the button below to sign for your stipend
            </Text>
          </View>
        )}
      </View>

      <TouchableOpacity
        style={styles.formCard}
        onPress={() => navigation.navigate('StipendForm', { user })}
      >
        <Text style={styles.formCardIcon}>{user.stipendFormCompleted ? '✅' : '📝'}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.formCardTitle}>Stipend & Transcript Form</Text>
          <Text style={styles.formCardSub}>
            {user.stipendFormCompleted ? 'Submitted — tap to view / edit' : 'Tap to fill in your details'}
          </Text>
        </View>
        <Text style={styles.formCardChevron}>›</Text>
      </TouchableOpacity>

      {!user.hasSigned && (
        <>
          {/* Phone: fingerprint + GPS. Hidden on PC (a laptop can't prove it's
              really on campus), where check-in with an admin is used instead. */}
          {!isWeb && (
            <TouchableOpacity
              style={[styles.signButton, loading && styles.signButtonDisabled]}
              onPress={handleSignGps}
              disabled={loading}
            >
              <Text style={styles.signButtonText}>
                {loading ? 'Processing...' : 'Sign for Stipend (Fingerprint + GPS)'}
              </Text>
            </TouchableOpacity>
          )}

          {/* PC / no-phone: show a personal code to the on-campus admin, who
              matches your face to your student card and signs you in. */}
          <TouchableOpacity
            style={[styles.codeSignButton, loading && styles.signButtonDisabled]}
            onPress={showMyCheckinCode}
            disabled={loading}
          >
            <Text style={styles.signButtonText}>
              {loading ? 'Processing...' : (isWeb ? 'Sign at campus desk — get my code' : 'No fingerprint? Check in at campus desk')}
            </Text>
          </TouchableOpacity>

          {showCode && myCode && (
            <View style={styles.codeBox}>
              <Text style={styles.codeHint}>Show this code to your campus admin at the signing desk:</Text>
              <Text style={styles.myCode}>{myCode}</Text>
              <Text style={styles.codeExpiry}>
                Expires {myCodeExp ? new Date(myCodeExp).toLocaleTimeString() : 'soon'} · they will verify your student card before signing you
              </Text>
              <TouchableOpacity style={styles.refreshCode} onPress={showMyCheckinCode} disabled={loading}>
                <Text style={styles.refreshCodeText}>↻ New code</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}

      {user.isBiometricEnrolled && !isWeb && (
        <View style={styles.biometricBadge}>
          <Text style={styles.biometricText}>👆 Fingerprint Enabled</Text>
        </View>
      )}

      <View style={styles.locationInfo}>
        <Text style={styles.locationText}>
          📍 {signingLoc ? `${signingLoc.placeName} campus` : (user?.campusId ? 'Campus location not set yet' : 'No campus selected')}
        </Text>
        <Text style={styles.locationSubtext}>
          {signingLoc
            ? `You must be within ${signingLoc.radiusMeters}m of this campus to sign`
            : 'Complete the Stipend & Transcript Form to choose your campus'}
        </Text>
      </View>

      <View style={styles.historyCard}>
        <Text style={styles.historyTitle}>My signing history</Text>
        {history.length === 0 ? (
          <Text style={styles.historyEmpty}>No signings yet. Your records will appear here.</Text>
        ) : (
          history.map((h) => (
            <View key={h.id} style={styles.historyRow}>
              <Text style={styles.historyCheck}>✅</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.historyDate}>{new Date(h.createdAt).toLocaleString()}</Text>
                <Text style={styles.historyMethod}>{methodLabel(h.method)}</Text>
              </View>
            </View>
          ))
        )}
      </View>

      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
        <Text style={styles.logoutText}>Logout</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 20,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  historyCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#eee',
  },
  historyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
  },
  historyEmpty: {
    fontSize: 14,
    color: '#999',
    fontStyle: 'italic',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  historyCheck: {
    fontSize: 18,
    marginRight: 12,
  },
  historyDate: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  historyMethod: {
    fontSize: 13,
    color: '#666',
    marginTop: 2,
  },
  header: {
    marginBottom: 20,
  },
  welcomeText: {
    fontSize: 16,
    color: '#666',
  },
  nameText: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
  },
  profileCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    flexDirection: 'row',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 3,
  },
  avatarContainer: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  avatarText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  infoContainer: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    color: '#666',
    marginTop: 5,
  },
  infoValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 5,
  },
  statusCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 3,
  },
  statusTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  signedStatus: {
    alignItems: 'center',
    padding: 20,
  },
  signedIcon: {
    fontSize: 50,
    marginBottom: 10,
  },
  signedText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  signedDate: {
    fontSize: 14,
    color: '#666',
    marginTop: 5,
  },
  notSignedStatus: {
    alignItems: 'center',
    padding: 20,
  },
  notSignedIcon: {
    fontSize: 50,
    marginBottom: 10,
  },
  notSignedText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#ff9800',
  },
  notSignedSubtext: {
    fontSize: 14,
    color: '#666',
    marginTop: 5,
    textAlign: 'center',
  },
  signButton: {
    backgroundColor: '#4CAF50',
    padding: 18,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 12,
  },
  signButtonDisabled: {
    backgroundColor: '#ccc',
  },
  codeToggle: {
    alignItems: 'center',
    marginBottom: 12,
  },
  codeToggleText: {
    color: '#1565c0',
    fontSize: 14,
    fontWeight: '600',
  },
  codeBox: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  codeHint: {
    fontSize: 13,
    color: '#666',
    marginBottom: 10,
  },
  codeInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 22,
    letterSpacing: 6,
    textAlign: 'center',
    marginBottom: 12,
  },
  codeSignButton: {
    backgroundColor: '#1565c0',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 12,
  },
  myCode: {
    fontSize: 44,
    fontWeight: 'bold',
    color: '#0d47a1',
    letterSpacing: 10,
    textAlign: 'center',
    marginVertical: 8,
  },
  codeExpiry: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
  },
  refreshCode: {
    marginTop: 12,
    alignItems: 'center',
  },
  refreshCodeText: {
    color: '#1565c0',
    fontWeight: 'bold',
    fontSize: 14,
  },
  signButtonText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  formCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  formCardIcon: {
    fontSize: 26,
    marginRight: 12,
  },
  formCardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  formCardSub: {
    fontSize: 13,
    color: '#666',
    marginTop: 2,
  },
  formCardChevron: {
    fontSize: 28,
    color: '#bbb',
    marginLeft: 8,
  },
  biometricBadge: {
    backgroundColor: '#e8f5e9',
    padding: 10,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 15,
  },
  biometricText: {
    color: '#2e7d32',
    fontSize: 14,
  },
  locationInfo: {
    backgroundColor: '#e3f2fd',
    padding: 15,
    borderRadius: 10,
    marginBottom: 20,
  },
  locationText: {
    fontSize: 14,
    color: '#1565c0',
    fontWeight: 'bold',
  },
  locationSubtext: {
    fontSize: 12,
    color: '#666',
    marginTop: 5,
  },
  logoutButton: {
    alignItems: 'center',
    padding: 15,
  },
  logoutText: {
    color: '#f44336',
    fontSize: 16,
  },
});