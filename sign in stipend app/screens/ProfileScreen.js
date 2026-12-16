// filepath: screens/ProfileScreen.js
import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, Image, ScrollView, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { updateUser } from '../utils/Storage';
import { notify } from '../utils/ui';
import BackButton from '../components/BackButton';

export default function ProfileScreen({ navigation, route }) {
  const [user, setUser] = useState(route.params?.user || null);
  const [formData, setFormData] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    studentId: user?.studentId || '',
    department: user?.department || '',
    yearOfStudy: user?.yearOfStudy || '',
    phone: user?.phone || '',
  });
  const [studentCardImage, setStudentCardImage] = useState(user?.studentCardImage || null);
  const [loading, setLoading] = useState(false);

  const updateField = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  // Turn a picked asset into a value we can persist + show. On web the raw uri
  // is a temporary blob: URL that won't survive a reload, so we store a base64
  // data URI (works the same on native) and it actually saves to the profile.
  const assetToValue = (asset) => {
    if (asset.base64) return `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`;
    return asset.uri;
  };

  const pickImage = async () => {
    // Web doesn't need (or support) the media-library permission prompt.
    if (Platform.OS !== 'web') {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        notify('Permission Required', 'Please allow access to your photo library.');
        return;
      }
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: Platform.OS !== 'web', // cropping UI isn't supported on web
      aspect: [4, 3],
      quality: 0.5,
      base64: true,
    });
    if (!result.canceled && result.assets?.length) {
      setStudentCardImage(assetToValue(result.assets[0]));
    }
  };

  const takePhoto = async () => {
    const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
    if (!permissionResult.granted) {
      notify('Permission Required', 'Please allow access to your camera.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.5,
      base64: true,
    });
    if (!result.canceled && result.assets?.length) {
      setStudentCardImage(assetToValue(result.assets[0]));
    }
  };

  const showImageOptions = () => {
    // On web there's no camera/gallery chooser and Alert buttons don't fire —
    // just open the file picker directly.
    if (Platform.OS === 'web') {
      pickImage();
      return;
    }
    Alert.alert(
      'Upload Student Card',
      'Choose an option',
      [
        { text: 'Take Photo', onPress: takePhoto },
        { text: 'Choose from Gallery', onPress: pickImage },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const handleSave = async () => {
    if (!formData.firstName || !formData.lastName || !formData.studentId) {
      notify('Missing details', 'Please fill in first name, last name and student ID.');
      return;
    }
    // The student ID card photo is the identity anchor — it's what the face is
    // verified against at signing, so it must be uploaded.
    if (!studentCardImage) {
      notify('Student ID required', 'Please upload a clear photo of your student ID card. It is used to verify your identity when you sign.');
      return;
    }

    setLoading(true);
    try {
      const result = await updateUser(user.id, {
        ...formData,
        studentCardImage: studentCardImage,
      });

      if (result.success) {
        // Navigate directly — don't trap navigation behind an Alert OK button
        // (that callback never fires on web, so the page would appear stuck).
        navigation.replace('BiometricEnrollment', { user: result.user });
      } else {
        notify('Could not save', result.message || 'Please try again.');
      }
    } catch (error) {
      notify('Error', 'Something went wrong while saving.');
    }
    setLoading(false);
  };

  return (
    <ScrollView style={styles.container}>
      <BackButton navigation={navigation} />
      <Text style={styles.header}>Student Profile</Text>
      <Text style={styles.subtitle}>Please complete your profile and upload your student card</Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Personal Information</Text>
        
        <TextInput
          style={styles.input}
          placeholder="First Name *"
          value={formData.firstName}
          onChangeText={(v) => updateField('firstName', v)}
        />
        
        <TextInput
          style={styles.input}
          placeholder="Last Name *"
          value={formData.lastName}
          onChangeText={(v) => updateField('lastName', v)}
        />
        
        <TextInput
          style={styles.input}
          placeholder="Student ID *"
          value={formData.studentId}
          onChangeText={(v) => updateField('studentId', v)}
          editable={!user?.studentId}
        />
        
        <TextInput
          style={styles.input}
          placeholder="Department"
          value={formData.department}
          onChangeText={(v) => updateField('department', v)}
        />
        
        <TextInput
          style={styles.input}
          placeholder="Year of Study (1-5)"
          value={formData.yearOfStudy}
          onChangeText={(v) => updateField('yearOfStudy', v)}
          keyboardType="numeric"
        />
        
        <TextInput
          style={styles.input}
          placeholder="Phone Number"
          value={formData.phone}
          onChangeText={(v) => updateField('phone', v)}
          keyboardType="phone-pad"
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Student Card Photo</Text>
        <Text style={styles.helpText}>Upload a photo of your student ID card for verification</Text>
        
        <TouchableOpacity style={styles.imageButton} onPress={showImageOptions}>
          {studentCardImage ? (
            <Image source={{ uri: studentCardImage }} style={styles.cardImage} />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Text style={styles.imagePlaceholderText}>📷</Text>
              <Text style={styles.imagePlaceholderLabel}>Tap to upload student card</Text>
            </View>
          )}
        </TouchableOpacity>
        
        {studentCardImage && (
          <TouchableOpacity style={styles.removeButton} onPress={() => setStudentCardImage(null)}>
            <Text style={styles.removeButtonText}>Remove Photo</Text>
          </TouchableOpacity>
        )}
      </View>

      <TouchableOpacity 
        style={styles.button} 
        onPress={handleSave}
        disabled={loading}
      >
        <Text style={styles.buttonText}>
          {loading ? 'Saving...' : 'Save & Continue'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 20,
  },
  header: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 20,
  },
  section: {
    marginBottom: 25,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#4CAF50',
    marginBottom: 10,
  },
  helpText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    padding: 15,
    marginBottom: 12,
    fontSize: 16,
  },
  imageButton: {
    borderWidth: 2,
    borderColor: '#ddd',
    borderRadius: 10,
    borderStyle: 'dashed',
    overflow: 'hidden',
  },
  imagePlaceholder: {
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f9f9f9',
  },
  imagePlaceholderText: {
    fontSize: 50,
  },
  imagePlaceholderLabel: {
    marginTop: 10,
    color: '#666',
    fontSize: 14,
  },
  cardImage: {
    width: '100%',
    height: 200,
    resizeMode: 'cover',
  },
  removeButton: {
    marginTop: 10,
    alignItems: 'center',
  },
  removeButtonText: {
    color: '#f44336',
    fontSize: 14,
  },
  button: {
    backgroundColor: '#4CAF50',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 40,
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
});