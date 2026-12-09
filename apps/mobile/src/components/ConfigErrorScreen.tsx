import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { BRAND } from '../constants/theme';

/**
 * Shown instead of the app when a release build was made without its API or landing URL.
 * Plain React Native text: it renders before fonts, theme and providers are set up.
 */
export function ConfigErrorScreen({ problems }: { problems: readonly string[] }) {
  return (
    <View style={{ flex: 1, backgroundColor: BRAND.navy, justifyContent: 'center', padding: 24 }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
        <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '700', marginBottom: 12 }}>
          This build is not configured
        </Text>
        <Text style={{ color: '#FFFFFF', opacity: 0.8, fontSize: 15, marginBottom: 16 }}>
          The app was built without the settings it needs to reach the server. Please install an
          updated version.
        </Text>
        {problems.map((problem) => (
          <Text key={problem} style={{ color: '#FFFFFF', opacity: 0.6, fontSize: 13, marginBottom: 4 }}>
            • {problem}
          </Text>
        ))}
      </ScrollView>
    </View>
  );
}
