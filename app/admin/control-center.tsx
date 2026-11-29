import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Dimensions,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { apiClient } from '../../services/api';
import { authService } from '../../services/authService';

interface SystemMetrics {
  platform: {
    totalUsers: number;
    activeUsers: number;
    onlineDrivers: number;
    activeMerchants: number;
    systemUptime: number | null;
    serverHealth: string;
  };
  transactions: {
    totalTransactions: number;
    todayTransactions: number;
    pendingTransactions: number;
    disputedTransactions: number | null;
    totalVolume: number;
    escrowBalance: number | null;
  };
  security: {
    fraudAlerts: number | null;
    suspiciousActivities: number | null;
    blockedUsers: number;
    securityIncidents: number | null;
  };
}

export default function AdminControlCenter() {
  const router = useRouter();
  const [screenData, setScreenData] = useState(Dimensions.get('window'));
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(false); // Added loading state
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [systemMetrics, setSystemMetrics] = useState<SystemMetrics>({
    platform: {
      totalUsers: 0,
      activeUsers: 0,
      onlineDrivers: 0,
      activeMerchants: 0,
      systemUptime: 0,
      serverHealth: 'Unavailable'
    },
    transactions: {
      totalTransactions: 0,
      todayTransactions: 0,
      pendingTransactions: 0,
      disputedTransactions: 0,
      totalVolume: 0,
      escrowBalance: 0
    },
    security: {
      fraudAlerts: 0,
      suspiciousActivities: 0,
      blockedUsers: 0,
      securityIncidents: 0
    }
  });

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setScreenData(window);
    });

    loadSystemMetrics();

    return () => subscription?.remove();
  }, []);

  const loadSystemMetrics = async () => {
    try {
      const token = await authService.getToken();
      if (!token) throw new Error('Admin authentication required');
      const response = await apiClient.get<SystemMetrics>('/functions/v1/admin/system-metrics', {
        Authorization: `Bearer ${token}`,
      });
      if (!response.success) throw new Error(response.error || 'Failed to load system metrics');
      if (response.data) {
        setSystemMetrics(response.data);
        setMetricsError(null);
      }
    } catch (error) {
      console.error('Error loading system metrics:', error);
      setMetricsError(error instanceof Error ? error.message : 'System metrics are unavailable.');
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadSystemMetrics();
    setRefreshing(false);
  };

  const formatCurrency = (amount: number | null) => {
    if (amount === null) return 'Not configured';
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN'
    }).format(amount);
  };

  const formatUptime = (seconds: number | null) => {
    if (seconds === null) return 'Not reported';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours}h ${minutes}m`;
  };

  const handleQuickAction = async (action: string) => {
    try {
      setLoading(true);
      const { adminService } = await import('../../services/adminService');

      switch (action) {
        case 'announcement':
          Alert.prompt(
            'Send Announcement',
            'Enter your announcement message:',
            async (text) => {
              if (text && text.trim()) {
                try {
                  const result = await adminService.sendAnnouncement({
                    title: 'Platform Announcement',
                    message: text.trim(),
                    targetAudience: 'all',
                    priority: 'medium'
                  });

                  if (result.success) {
                    Alert.alert('Success', 'Announcement sent successfully to all users');
                  } else {
                    Alert.alert('Error', result.error || 'Failed to send announcement');
                  }
                } catch (error) {
                  console.error('Send announcement error:', error);
                  Alert.alert('Error', 'Failed to send announcement');
                }
              }
            },
            'plain-text'
          );
          break;
        case 'maintenance':
          Alert.alert(
            'Maintenance Mode',
            'Enable maintenance mode? This will temporarily disable transactions.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Enable',
                style: 'destructive',
                onPress: async () => {
                  try {
                    const result = await adminService.setMaintenanceMode(true, 'System under maintenance. We will be back shortly.');

                    if (result.success) {
                      Alert.alert('Success', 'Maintenance mode enabled. Users will see a maintenance message.');
                      await loadSystemMetrics();
                    } else {
                      Alert.alert('Error', result.error || 'Failed to enable maintenance mode');
                    }
                  } catch (error) {
                    console.error('Maintenance mode error:', error);
                    Alert.alert('Error', 'Failed to enable maintenance mode');
                  }
                }
              }
            ]
          );
          break;
        case 'reports':
          router.push('/admin/analytics');
          break;
        case 'escrow':
          router.push('/admin/escrow-management');
          break;
        case 'kyc':
          router.push('/admin/kyc-verification');
          break;
        case 'moderation':
          router.push('/admin/moderation');
          break;

        // Implementing real control center actions
        case 'Emergency Shutdown':
          Alert.alert(
            'Confirm Emergency Shutdown',
            'This will temporarily disable all transactions. Continue?',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Confirm',
                style: 'destructive',
                onPress: async () => {
                  const result = await adminService.setMaintenanceMode(true);
                  if (result.success) {
                    Alert.alert('Success', 'System maintenance mode enabled');
                  } else {
                    Alert.alert('Error', result.error || 'Failed to enable maintenance mode');
                  }
                },
              },
            ]
          );
          break;

        case 'System Health Check':
          // const healthResult = await adminService.getSystemHealth(); // Method not available in current adminService
          // System health check functionality not available in current adminService
          Alert.alert('Info', 'System health check is not currently available');
          break;

        case 'Clear Cache':
          Alert.alert(
            'Clear Cache',
            'This will clear all cached data. Continue?',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Confirm',
                onPress: async () => {
                  // Clear AsyncStorage cache
                  const AsyncStorage = await import('@react-native-async-storage/async-storage').then(m => m.default);
                  await AsyncStorage.clear();
                  Alert.alert('Success', 'Cache cleared successfully');
                },
              },
            ]
          );
          break;

        case 'Backup Database':
          // const backupResult = await adminService.createBackup(); // Method not available in current adminService
          // Database backup functionality not available in current adminService
          Alert.alert('Info', 'Database backup is not currently available');
          break;

        default:
          Alert.alert('Info', `${action} executed`);
      }
    } catch (error) {
      console.error(`Error executing ${action}:`, error);
      Alert.alert('Error', `Failed to execute ${action}`);
    } finally {
      setLoading(false);
    }
  };

  const MetricCard = ({ title, value, subtitle, icon, color }: {
    title: string;
    value: string | number;
    subtitle: string;
    icon: string;
    color: string;
  }) => (
    <View style={[styles.metricCard, { borderLeftColor: color, borderLeftWidth: 4 }]}>
      <View style={styles.metricHeader}>
        <Text style={styles.metricTitle}>{title}</Text>
        <Ionicons name={icon as any} size={24} color={color} />
      </View>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricSubtitle}>{subtitle}</Text>
    </View>
  );

  const styles = getResponsiveStyles(screenData);

  return (
    <LinearGradient
      colors={['rgb(11, 26, 81)', '#1e3a8a']}
      style={styles.container}
    >
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={24} color="white" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Admin Control Center</Text>
        <TouchableOpacity
          style={styles.refreshButton}
          onPress={onRefresh}
        >
          <Ionicons name="refresh" size={24} color="white" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {metricsError ? (
          <View style={{ padding: 24, alignItems: 'center' }}>
            <Text style={{ color: 'white', textAlign: 'center', marginBottom: 16 }}>
              System metrics are unavailable: {metricsError}
            </Text>
            <TouchableOpacity onPress={() => void loadSystemMetrics()}>
              <Text style={{ color: 'white', fontWeight: '700' }}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
        {/* System Status Cards */}
        <View style={styles.metricsGrid}>
          <MetricCard
            title="Active Users"
            value={systemMetrics.platform.activeUsers.toLocaleString()}
            subtitle={`${systemMetrics.platform.onlineDrivers} drivers online`}
            icon="people"
            color="#4ade80"
          />

          <MetricCard
            title="Escrow Balance"
            value={formatCurrency(systemMetrics.transactions.escrowBalance)}
            subtitle={`${systemMetrics.transactions.pendingTransactions} pending`}
            icon="card"
            color="#f59e0b"
          />

          <MetricCard
            title="Security Alerts"
            value={systemMetrics.security.fraudAlerts ?? '—'}
            subtitle={`${systemMetrics.security.securityIncidents ?? '—'} incidents today`}
            icon="shield-checkmark"
            color="#ef4444"
          />

          <MetricCard
            title="System Health"
            value={systemMetrics.platform.serverHealth}
            subtitle={`Uptime: ${formatUptime(systemMetrics.platform.systemUptime)}`}
            icon="pulse"
            color="#8b5cf6"
          />
        </View>

        {/* Tabs */}
        <View style={styles.tabs}>
          {[
            { key: 'overview', label: 'Overview' },
            { key: 'transactions', label: 'Transactions' },
            { key: 'security', label: 'Security' },
            { key: 'actions', label: 'Quick Actions' }
          ].map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[
                styles.tab,
                activeTab === tab.key && styles.activeTab
              ]}
              onPress={() => setActiveTab(tab.key)}
            >
              <Text style={[
                styles.tabText,
                activeTab === tab.key && styles.activeTabText
              ]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Tab Content */}
        {activeTab === 'overview' && (
          <View style={styles.tabContent}>
            <View style={styles.overviewCard}>
              <Text style={styles.cardTitle}>Real-time Activity</Text>
              <View style={styles.activityItem}>
                <Text style={styles.activityLabel}>Today&apos;s Transactions</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{systemMetrics.transactions.todayTransactions}</Text>
                </View>
              </View>
              <View style={styles.activityItem}>
                <Text style={styles.activityLabel}>Active Merchants</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{systemMetrics.platform.activeMerchants}</Text>
                </View>
              </View>
              <View style={styles.activityItem}>
                <Text style={styles.activityLabel}>Online Drivers</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{systemMetrics.platform.onlineDrivers}</Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {activeTab === 'transactions' && (
          <View style={styles.tabContent}>
            <View style={styles.overviewCard}>
              <Text style={styles.cardTitle}>Transaction Overview</Text>
              <View style={styles.activityItem}>
                <Text style={styles.activityLabel}>Total Transactions</Text>
                <Text style={styles.activityLabel}>{systemMetrics.transactions.totalTransactions.toLocaleString()}</Text>
              </View>
              <View style={styles.activityItem}>
                <Text style={styles.activityLabel}>Total Volume</Text>
                <Text style={styles.activityLabel}>{formatCurrency(systemMetrics.transactions.totalVolume)}</Text>
              </View>
              <View style={styles.activityItem}>
                <Text style={styles.activityLabel}>Disputed Transactions</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{systemMetrics.transactions.disputedTransactions ?? '—'}</Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {activeTab === 'security' && (
          <View style={styles.tabContent}>
            <View style={styles.overviewCard}>
              <Text style={styles.cardTitle}>Security Overview</Text>
              <View style={styles.activityItem}>
                <Text style={styles.activityLabel}>Suspicious Activities</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{systemMetrics.security.suspiciousActivities ?? '—'}</Text>
                </View>
              </View>
              <View style={styles.activityItem}>
                <Text style={styles.activityLabel}>Blocked Users</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{systemMetrics.security.blockedUsers}</Text>
                </View>
              </View>
              <View style={styles.activityItem}>
                <Text style={styles.activityLabel}>Security Incidents</Text>
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{systemMetrics.security.securityIncidents ?? '—'}</Text>
                </View>
              </View>
            </View>
          </View>
        )}


        {activeTab === 'actions' && (
          <View style={styles.tabContent}>
            <View style={styles.actionsGrid}>
              <TouchableOpacity
                style={styles.actionCard}
                onPress={() => handleQuickAction('escrow')}
              >
                <Ionicons name="shield-checkmark" size={32} color="rgb(11, 26, 81)" />
                <Text style={styles.actionTitle}>Escrow Management</Text>
                <Text style={styles.actionDescription}>Manage escrow transactions</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionCard}
                onPress={() => handleQuickAction('kyc')}
              >
                <Ionicons name="document-text" size={32} color="rgb(11, 26, 81)" />
                <Text style={styles.actionTitle}>KYC Verification</Text>
                <Text style={styles.actionDescription}>Review user documents</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionCard}
                onPress={() => handleQuickAction('moderation')}
              >
                <Ionicons name="eye" size={32} color="rgb(11, 26, 81)" />
                <Text style={styles.actionTitle}>Content Moderation</Text>
                <Text style={styles.actionDescription}>Review reported content</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionCard}
                onPress={() => handleQuickAction('announcement')}
              >
                <Ionicons name="megaphone" size={32} color="rgb(11, 26, 81)" />
                <Text style={styles.actionTitle}>Send Announcement</Text>
                <Text style={styles.actionDescription}>Platform-wide notifications</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionCard}
                onPress={() => handleQuickAction('maintenance')}
              >
                <Ionicons name="settings" size={32} color="rgb(11, 26, 81)" />
                <Text style={styles.actionTitle}>Maintenance Mode</Text>
                <Text style={styles.actionDescription}>System maintenance controls</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionCard}
                onPress={() => handleQuickAction('reports')}
              >
                <Ionicons name="bar-chart" size={32} color="rgb(11, 26, 81)" />
                <Text style={styles.actionTitle}>Generate Reports</Text>
                <Text style={styles.actionDescription}>Analytics and reports</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionCard}
                onPress={() => handleQuickAction('Emergency Shutdown')}
              >
                <Ionicons name="power" size={32} color="rgb(11, 26, 81)" />
                <Text style={styles.actionTitle}>Emergency Shutdown</Text>
                <Text style={styles.actionDescription}>Disable all transactions</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionCard}
                onPress={() => handleQuickAction('System Health Check')}
              >
                <Ionicons name="pulse" size={32} color="rgb(11, 26, 81)" />
                <Text style={styles.actionTitle}>System Health Check</Text>
                <Text style={styles.actionDescription}>Check system status</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionCard}
                onPress={() => handleQuickAction('Clear Cache')}
              >
                <Ionicons name="trash" size={32} color="rgb(11, 26, 81)" />
                <Text style={styles.actionTitle}>Clear Cache</Text>
                <Text style={styles.actionDescription}>Clear application cache</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionCard}
                onPress={() => handleQuickAction('Backup Database')}
              >
                <Ionicons name="cloud-upload" size={32} color="rgb(11, 26, 81)" />
                <Text style={styles.actionTitle}>Backup Database</Text>
                <Text style={styles.actionDescription}>Create database backup</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
          </>
        )}
      </ScrollView>
      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="white" />
        </View>
      )}
    </LinearGradient>
  );
}

const getResponsiveStyles = (screenData: any) => {
  const { width, height } = screenData;
  const isTablet = width >= 768;
  const isSmallScreen = width < 350;

  return StyleSheet.create({
    container: {
      flex: 1,
    },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: Math.max(16, width * 0.05),
      paddingTop: Math.max(50, height * 0.07),
    },
    backButton: {
      padding: Math.max(8, width * 0.02),
    },
    headerTitle: {
      fontSize: isTablet ? 24 : isSmallScreen ? 18 : 20,
      fontWeight: "bold",
      color: "white",
    },
    refreshButton: {
      padding: Math.max(8, width * 0.02),
    },
    content: {
      flex: 1,
      backgroundColor: "white",
      borderTopLeftRadius: 35,
      borderTopRightRadius: 35,
      paddingTop: Math.max(24, height * 0.03),
    },
    metricsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      paddingHorizontal: Math.max(16, width * 0.05),
      gap: Math.max(12, width * 0.03),
      marginBottom: 24,
    },
    metricCard: {
      width: isTablet ? '47%' : '100%',
      backgroundColor: 'white',
      padding: Math.max(16, width * 0.04),
      borderRadius: 12,
      boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
      marginBottom: isTablet ? 0 : 12,
    },
    metricHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    metricTitle: {
      fontSize: isTablet ? 14 : isSmallScreen ? 12 : 13,
      fontWeight: '600',
      color: '#6b7280',
    },
    metricValue: {
      fontSize: isTablet ? 24 : isSmallScreen ? 18 : 20,
      fontWeight: 'bold',
      color: '#111827',
      marginBottom: 4,
    },
    metricSubtitle: {
      fontSize: isTablet ? 12 : isSmallScreen ? 10 : 11,
      color: '#9ca3af',
    },
    tabs: {
      flexDirection: 'row',
      paddingHorizontal: Math.max(16, width * 0.05),
      marginBottom: 16,
      gap: 8,
    },
    tab: {
      flex: 1,
      paddingVertical: Math.max(10, height * 0.012),
      paddingHorizontal: Math.max(12, width * 0.03),
      borderRadius: 20,
      backgroundColor: '#f3f4f6',
      alignItems: 'center',
    },
    activeTab: {
      backgroundColor: 'rgb(11, 26, 81)',
    },
    tabText: {
      fontSize: isTablet ? 14 : isSmallScreen ? 11 : 12,
      fontWeight: '500',
      color: '#6b7280',
    },
    activeTabText: {
      color: 'white',
    },
    tabContent: {
      paddingHorizontal: Math.max(16, width * 0.05),
      paddingBottom: Math.max(32, height * 0.04),
    },
    overviewCard: {
      backgroundColor: 'white',
      padding: Math.max(16, width * 0.04),
      borderRadius: 12,
      boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
    },
    cardTitle: {
      fontSize: isTablet ? 18 : isSmallScreen ? 14 : 16,
      fontWeight: '600',
      color: '#111827',
      marginBottom: 16,
    },
    activityItem: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: '#f3f4f6',
    },
    activityLabel: {
      fontSize: isTablet ? 14 : isSmallScreen ? 12 : 13,
      color: '#6b7280',
    },
    badge: {
      backgroundColor: '#dbeafe',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 12,
    },
    badgeText: {
      fontSize: isTablet ? 12 : isSmallScreen ? 10 : 11,
      fontWeight: '600',
      color: '#2563eb',
    },
    actionsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: Math.max(12, width * 0.03),
    },
    actionCard: {
      width: isTablet ? '31%' : '47%',
      backgroundColor: 'white',
      padding: Math.max(16, width * 0.04),
      borderRadius: 12,
      alignItems: 'center',
      boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
      minHeight: 120,
      justifyContent: 'center',
    },
    actionTitle: {
      fontSize: isTablet ? 14 : isSmallScreen ? 11 : 12,
      fontWeight: '600',
      color: '#111827',
      marginTop: 8,
      textAlign: 'center',
    },
    actionDescription: {
      fontSize: isTablet ? 12 : isSmallScreen ? 10 : 11,
      color: '#6b7280',
      marginTop: 4,
      textAlign: 'center',
    },
    loadingOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      alignItems: 'center',
    },
  });
};