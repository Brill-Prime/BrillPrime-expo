import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { transactionService, type TransactionRecord } from '../../services/transactionService';

export default function TransactionDetailsScreen() {
  const router = useRouter();
  const { transactionId } = useLocalSearchParams<{ transactionId: string }>();
  const [transaction, setTransaction] = useState<TransactionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;

    const loadTransaction = async () => {
      setLoading(true);
      setError(null);
      const result = await transactionService.getTransactionById(transactionId || '');
      if (!active) return;

      if (!result.success || !result.transaction) {
        setError(result.error || 'Unable to load transaction');
      } else {
        setTransaction(result.transaction);
      }
      setLoading(false);
    };

    void loadTransaction();
    return () => {
      active = false;
    };
  }, [transactionId, retry]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Transaction Details</Text>
        <View style={styles.placeholder} />
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#0b1a51" />
          <Text style={styles.secondaryText}>Loading transaction...</Text>
        </View>
      ) : error ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => setRetry(value => value + 1)}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : transaction ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.amountCard}>
            <Ionicons name="receipt-outline" size={32} color="#667eea" />
            <Text style={styles.amount}>
              ₦{Number(transaction.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </Text>
            <Text style={styles.description}>{transaction.description || 'Transaction'}</Text>
            <Text style={[styles.status, transaction.status.toLowerCase() === 'failed' && styles.failedStatus]}>
              {transaction.status.toUpperCase()}
            </Text>
          </View>

          <View style={styles.detailsCard}>
            <DetailRow label="Type" value={transaction.type} />
            <DetailRow label="Date" value={new Date(transaction.date).toLocaleString()} />
            <DetailRow label="Transaction ID" value={transaction.id} />
            {transaction.orderId && <DetailRow label="Order ID" value={transaction.orderId} />}
            {transaction.paymentMethod && <DetailRow label="Payment method" value={transaction.paymentMethod} />}
          </View>
        </ScrollView>
      ) : null}
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 54,
    paddingBottom: 16,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#333',
  },
  placeholder: {
    width: 40,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  secondaryText: {
    color: '#6b7280',
    marginTop: 12,
  },
  errorText: {
    color: '#b91c1c',
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#0b1a51',
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginTop: 16,
  },
  retryText: {
    color: 'white',
    fontWeight: '600',
  },
  amountCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    alignItems: 'center',
    padding: 24,
  },
  amount: {
    color: '#111827',
    fontSize: 28,
    fontWeight: '700',
    marginTop: 12,
  },
  description: {
    color: '#6b7280',
    fontSize: 16,
    textAlign: 'center',
    marginTop: 8,
  },
  status: {
    color: '#059669',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 12,
  },
  failedStatus: {
    color: '#dc2626',
  },
  detailsCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    paddingHorizontal: 16,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
  },
  detailLabel: {
    color: '#6b7280',
    flexShrink: 0,
  },
  detailValue: {
    color: '#111827',
    flex: 1,
    textAlign: 'right',
  },
});
