
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Dimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { paymentService } from '../../services/paymentService';

interface PaymentMethod {
  id: string;
  type: 'CARD' | 'BANK_TRANSFER';
  title: string;
  subtitle: string;
  icon: 'card-outline' | 'business-outline';
  brand?: string;
  isDefault: boolean;
}

export default function PaymentMethodsScreen() {
  const router = useRouter();
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [screenDimensions, setScreenDimensions] = useState(Dimensions.get('window'));

  useEffect(() => {
    loadPaymentMethods();
    
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setScreenDimensions(window);
    });

    return () => subscription?.remove();
  }, []);

  const loadPaymentMethods = async () => {
    try {
      const response = await paymentService.getPaymentMethods();
      if (!response.success) throw new Error(response.error || 'Failed to load payment methods');
      setPaymentMethods((response.data || []).map((method) => ({
        id: method.id,
        type: method.type,
        title: method.type === 'CARD' ? 'Credit/Debit Card' : 'Bank Account',
        subtitle: method.type === 'CARD'
          ? `${method.brand || 'Card'} ending in ${method.last4 || '••••'}`
          : `Bank account ending in ${method.last4 || '••••'}`,
        icon: method.type === 'CARD' ? 'card-outline' : 'business-outline',
        brand: method.brand,
        isDefault: method.isDefault,
      })));
    } catch (error) {
      console.error('Error loading payment methods:', error);
      setPaymentMethods([]);
      Alert.alert('Unable to load payment methods', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handleSetDefault = async (methodId: string) => {
    try {
      const response = await paymentService.setDefaultPaymentMethod(methodId);
      if (!response.success) throw new Error(response.error || 'Failed to update default payment method');
      await loadPaymentMethods();
    } catch (error) {
      console.error('Error updating payment methods:', error);
      Alert.alert('Unable to update payment method', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handleRemoveMethod = (methodId: string) => {
    const method = paymentMethods.find(m => m.id === methodId);
    
    Alert.alert(
      'Remove Payment Method',
      `Remove "${method?.title}" from your account?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await paymentService.removePaymentMethod(methodId);
              if (!response.success) throw new Error(response.error || 'Failed to remove payment method');
              setPaymentMethods((current) => current.filter((entry) => entry.id !== methodId));
              Alert.alert('Success', 'Payment method removed successfully');
            } catch (error) {
              console.error('Error removing payment method:', error);
              Alert.alert('Unable to remove payment method', error instanceof Error ? error.message : 'Please try again.');
            }
          }
        }
      ]
    );
  };

  const handleAddPaymentMethod = () => {
    Alert.alert(
      'Add Payment Method',
      'Payment methods cannot be added until secure provider tokenization is configured. Do not enter card or bank account details.',
      [{ text: 'OK' }]
    );
  };

  const getMethodColor = (type: string) => {
    switch (type) {
      case 'CARD': return '#2f75c2';
      case 'BANK_TRANSFER': return '#27ae60';
      default: return '#95a5a6';
    }
  };

  const responsivePadding = Math.max(20, screenDimensions.width * 0.05);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingHorizontal: responsivePadding }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color="#1b1b1b" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Payment Methods</Text>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={handleAddPaymentMethod}
        >
          <Ionicons name="add" size={24} color="#2f75c2" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: responsivePadding }}>
          {/* Info Card */}
          <View style={styles.infoCard}>
            <Ionicons name="shield-checkmark" size={24} color="#27ae60" />
            <View style={styles.infoContent}>
              <Text style={styles.infoTitle}>Secure Payments</Text>
              <Text style={styles.infoText}>
                Only payment methods tokenized by a configured provider can be saved.
              </Text>
            </View>
          </View>

          {/* Payment Methods */}
          {paymentMethods.map((method) => (
            <View key={method.id} style={styles.methodCard}>
              <View style={styles.methodHeader}>
                <View style={styles.methodInfo}>
                  <View style={[
                    styles.methodIcon, 
                    { backgroundColor: `${getMethodColor(method.type)}15` }
                  ]}>
                    <Ionicons
                      name={method.icon}
                      size={24} 
                      color={getMethodColor(method.type)} 
                    />
                  </View>
                  <View style={styles.methodDetails}>
                    <View style={styles.methodTitleRow}>
                      <Text style={styles.methodTitle}>{method.title}</Text>
                      {method.isDefault && (
                        <View style={styles.defaultBadge}>
                          <Text style={styles.defaultText}>Default</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.methodSubtitle}>{method.subtitle}</Text>
                  </View>
                </View>
                
                <TouchableOpacity
                  style={styles.moreButton}
                  onPress={() => {
                    Alert.alert(
                      method.title,
                      'Choose an action',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        ...(!method.isDefault ? [
                          {
                            text: 'Set as Default',
                            onPress: () => handleSetDefault(method.id)
                          }
                        ] : []),
                        {
                          text: 'Remove',
                          style: 'destructive',
                          onPress: () => handleRemoveMethod(method.id)
                        }
                      ]
                    );
                  }}
                >
                  <Ionicons name="ellipsis-vertical" size={20} color="#666" />
                </TouchableOpacity>
              </View>

              {!method.isDefault && (
                <TouchableOpacity
                  style={styles.setDefaultButton}
                  onPress={() => handleSetDefault(method.id)}
                >
                  <Text style={styles.setDefaultText}>Set as Default</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}

          {/* Add New Method */}
          <TouchableOpacity style={styles.addMethodCard} onPress={handleAddPaymentMethod}>
            <Ionicons name="add-circle-outline" size={32} color="#2f75c2" />
            <Text style={styles.addMethodText}>Add New Payment Method</Text>
            <Text style={styles.addMethodSubtext}>
              Secure provider setup is not available yet
            </Text>
          </TouchableOpacity>

          <View style={styles.bottomSpacing} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 60,
    paddingBottom: 15,
    backgroundColor: '#f5f5f5',
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1b1b1b',
    flex: 1,
    textAlign: 'center',
  },
  addButton: {
    padding: 8,
  },
  content: {
    flex: 1,
    paddingTop: 10,
  },
  infoCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    marginBottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  infoContent: {
    marginLeft: 15,
    flex: 1,
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1b1b1b',
    marginBottom: 5,
  },
  infoText: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
  },
  methodCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  methodHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  methodInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  methodIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  methodDetails: {
    flex: 1,
  },
  methodTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 5,
  },
  methodTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1b1b1b',
    marginRight: 10,
  },
  defaultBadge: {
    backgroundColor: '#2f75c2',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  defaultText: {
    fontSize: 12,
    color: '#fff',
    fontWeight: '600',
  },
  methodSubtitle: {
    fontSize: 14,
    color: '#666',
  },
  moreButton: {
    padding: 5,
  },
  cardPreview: {
    backgroundColor: '#f8f9fa',
    borderRadius: 10,
    padding: 15,
    marginTop: 15,
    marginBottom: 10,
  },
  cardNumber: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1b1b1b',
    marginBottom: 10,
    letterSpacing: 2,
  },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardInfo: {
    fontSize: 12,
    color: '#666',
    fontWeight: '600',
  },
  setDefaultButton: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#2f75c2',
    marginTop: 10,
  },
  setDefaultText: {
    fontSize: 12,
    color: '#2f75c2',
    fontWeight: '600',
  },
  addMethodCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 30,
    alignItems: 'center',
    marginTop: 10,
    borderWidth: 2,
    borderColor: '#e9ecef',
    borderStyle: 'dashed',
  },
  addMethodText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2f75c2',
    marginTop: 10,
    marginBottom: 5,
  },
  addMethodSubtext: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  bottomSpacing: {
    height: 30,
  },
});
