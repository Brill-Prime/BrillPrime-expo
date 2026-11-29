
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
  Modal,
  TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { adminService, type AdminUser } from '../../services/adminService';

type User = AdminUser;

type RoleFilter = 'all' | AdminUser['role'];
type StatusFilter = 'all' | AdminUser['status'];
const roleFilters: RoleFilter[] = ['all', 'CONSUMER', 'MERCHANT', 'DRIVER', 'ADMIN'];
const statusFilters: StatusFilter[] = ['all', 'ACTIVE', 'SUSPENDED'];

export default function AdminUserManagement() {
  const router = useRouter();
  const [screenData, setScreenData] = useState(Dimensions.get('window'));
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<User[]>([]);
  const [selectedRole, setSelectedRole] = useState<RoleFilter>('all');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [showUserModal, setShowUserModal] = useState(false);
  const [suspensionReason, setSuspensionReason] = useState('');
  const [actionInProgress, setActionInProgress] = useState(false);

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      setScreenData(window);
    });
    loadUsers();
    return () => subscription?.remove();
  }, []);

  const filterUsers = () => {
    let filtered = [...users];

    if (selectedRole !== 'all') {
      filtered = filtered.filter(user => user.role === selectedRole);
    }

    if (selectedStatus !== 'all') {
      filtered = filtered.filter(user => user.status === selectedStatus);
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(user =>
        user.fullName.toLowerCase().includes(query) ||
        user.email.toLowerCase().includes(query) ||
        user.phone.includes(query)
      );
    }

    setFilteredUsers(filtered);
  };

  useEffect(() => {
    filterUsers();
  }, [users, selectedRole, selectedStatus, searchQuery]);

  const loadUsers = async () => {
    if (users.length === 0) setLoading(true);
    setLoadError(null);
    try {
      const response = await adminService.getUsers();
      if (!response.success) throw new Error(response.error || 'Failed to load users');
      setUsers(response.data?.users || []);
    } catch (error) {
      console.error('Error loading users:', error);
      setLoadError(error instanceof Error ? error.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await loadUsers();
    } finally {
      setRefreshing(false);
    }
  };

  const handleUserAction = async (userId: string, action: 'activate' | 'suspend', reason?: string) => {
    Alert.alert(
      'Confirm Action',
      `Are you sure you want to ${action} this user?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          style: action === 'suspend' ? 'destructive' : 'default',
          onPress: async () => {
            if (actionInProgress) return;
            setActionInProgress(true);
            try {
              const response = await adminService.toggleUserBlock(userId, action === 'suspend', reason);
              if (!response.success) throw new Error(response.error || `Failed to ${action} user`);

              const status: User['status'] = action === 'activate' ? 'ACTIVE' : 'SUSPENDED';
              const updateUser = (user: User) => user.id === userId ? { ...user, status } : user;
              setUsers(prev => prev.map(updateUser));
              setSelectedUser(current => current ? updateUser(current) : current);

              Alert.alert('Success', `User ${action}d successfully`);
              setShowUserModal(false);
              setSuspensionReason('');
            } catch (error) {
              console.error(`Error ${action}ing user:`, error);
              Alert.alert('Error', error instanceof Error ? error.message : `Failed to ${action} user`);
            } finally {
              setActionInProgress(false);
            }
          }
        }
      ]
    );
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'ACTIVE': return '#10b981';
      case 'SUSPENDED': return '#f59e0b';
      default: return '#6b7280';
    }
  };

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'CONSUMER': return '#8b5cf6';
      case 'MERCHANT': return '#ec4899';
      case 'DRIVER': return '#06b6d4';
      default: return '#6b7280';
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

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
        <Text style={styles.headerTitle}>User Management</Text>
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
        {/* Search */}
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={20} color="#666" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search users..."
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>

        {/* Stats */}
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{users.length}</Text>
            <Text style={styles.statLabel}>Total Users</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{users.filter(u => u.status === 'ACTIVE').length}</Text>
            <Text style={styles.statLabel}>Active</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{users.filter(u => u.status === 'SUSPENDED').length}</Text>
            <Text style={styles.statLabel}>Suspended</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{users.filter(u => u.kycStatus === 'PENDING').length}</Text>
            <Text style={styles.statLabel}>KYC Pending</Text>
          </View>
        </View>

        {/* Filters */}
        <View style={styles.filterContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
            <Text style={styles.filterLabel}>Role:</Text>
            {roleFilters.map(role => (
              <TouchableOpacity
                key={role}
                style={[
                  styles.filterButton,
                  selectedRole === role && styles.activeFilter
                ]}
                onPress={() => setSelectedRole(role)}
              >
                <Text style={[
                  styles.filterButtonText,
                  selectedRole === role && styles.activeFilterText
                ]}>
                  {role.charAt(0) + role.slice(1).toLowerCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
            <Text style={styles.filterLabel}>Status:</Text>
            {statusFilters.map(status => (
              <TouchableOpacity
                key={status}
                style={[
                  styles.filterButton,
                  selectedStatus === status && styles.activeFilter
                ]}
                onPress={() => setSelectedStatus(status)}
              >
                <Text style={[
                  styles.filterButtonText,
                  selectedStatus === status && styles.activeFilterText
                ]}>
                  {status.charAt(0) + status.slice(1).toLowerCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Users List */}
        <View style={styles.usersList}>
          {loadError && (
            <View style={styles.errorCard}>
              <Text style={styles.errorText}>{loadError}</Text>
              <TouchableOpacity onPress={loadUsers}>
                <Text style={styles.retryText}>Try again</Text>
              </TouchableOpacity>
            </View>
          )}
          {loading ? (
            <Text style={styles.emptyText}>Loading users...</Text>
          ) : filteredUsers.length === 0 ? (
            <Text style={styles.emptyText}>No users match these filters.</Text>
          ) : filteredUsers.map(user => (
            <TouchableOpacity
              key={user.id}
              style={styles.userCard}
              onPress={() => {
                setSelectedUser(user);
                setShowUserModal(true);
              }}
            >
              <View style={styles.userHeader}>
                <View style={styles.userInfo}>
                  <Text style={styles.userName}>{user.fullName}</Text>
                  <Text style={styles.userEmail}>{user.email}</Text>
                  <Text style={styles.userPhone}>{user.phone}</Text>
                </View>
                <View style={styles.userBadges}>
                  <View style={[styles.roleBadge, { backgroundColor: getRoleColor(user.role) }]}>
                    <Text style={styles.badgeText}>{user.role}</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: getStatusColor(user.status) }]}>
                    <Text style={styles.badgeText}>{user.status}</Text>
                  </View>
                </View>
              </View>

              <View style={styles.userDetails}>
                <Text style={styles.detailText}>Joined: {formatDate(user.createdAt)}</Text>
                <Text style={styles.detailText}>Last Active: {formatDate(user.lastActive)}</Text>
                <Text style={styles.detailText}>KYC: {user.kycStatus}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* User Details Modal */}
      <Modal
        visible={showUserModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowUserModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>User Details</Text>
              <TouchableOpacity onPress={() => setShowUserModal(false)}>
                <Ionicons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            {selectedUser && (
              <ScrollView style={styles.modalBody}>
                <Text style={styles.modalUserName}>{selectedUser.fullName}</Text>

                <View style={styles.modalSection}>
                  <Text style={styles.modalSectionTitle}>Contact Information</Text>
                  <Text style={styles.modalText}>Email: {selectedUser.email}</Text>
                  <Text style={styles.modalText}>Phone: {selectedUser.phone}</Text>
                </View>

                <View style={styles.modalSection}>
                  <Text style={styles.modalSectionTitle}>Account Status</Text>
                  <Text style={styles.modalText}>Role: {selectedUser.role}</Text>
                  <Text style={styles.modalText}>Status: {selectedUser.status}</Text>
                  <Text style={styles.modalText}>KYC: {selectedUser.kycStatus}</Text>
                </View>

                <View style={styles.modalActions}>
                  {selectedUser.status === 'ACTIVE' && (
                    <>
                      <TextInput
                        style={styles.reasonInput}
                        value={suspensionReason}
                        onChangeText={setSuspensionReason}
                        placeholder="Reason for suspension (optional)"
                        maxLength={500}
                        multiline
                      />
                      <TouchableOpacity
                        style={[styles.actionButton, { backgroundColor: '#f59e0b' }]}
                        onPress={() => handleUserAction(selectedUser.id, 'suspend', suspensionReason)}
                        disabled={actionInProgress}
                      >
                        <Text style={styles.actionButtonText}>{actionInProgress ? 'Updating...' : 'Suspend'}</Text>
                      </TouchableOpacity>
                    </>
                  )}

                  {selectedUser.status === 'SUSPENDED' && (
                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: '#10b981' }]}
                      onPress={() => handleUserAction(selectedUser.id, 'activate')}
                      disabled={actionInProgress}
                    >
                      <Text style={styles.actionButtonText}>{actionInProgress ? 'Updating...' : 'Activate'}</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.actionButton, { backgroundColor: '#3b82f6' }]}
                    onPress={() => {
                      setShowUserModal(false);
                      router.push(`/admin/kyc-verification`);
                    }}
                  >
                    <Text style={styles.actionButtonText}>View KYC</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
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
    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#f8f9fa',
      borderRadius: 10,
      paddingHorizontal: 15,
      marginHorizontal: Math.max(16, width * 0.05),
      marginBottom: 20,
    },
    searchInput: {
      flex: 1,
      paddingVertical: 12,
      paddingLeft: 10,
      fontSize: 16,
    },
    statsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      paddingHorizontal: Math.max(16, width * 0.05),
      gap: Math.max(12, width * 0.03),
      marginBottom: 20,
    },
    statCard: {
      width: isTablet ? '22%' : '47%',
      backgroundColor: 'white',
      padding: Math.max(16, width * 0.04),
      borderRadius: 12,
      alignItems: 'center',
      // @ts-ignore
      boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
    },
    statValue: {
      fontSize: isTablet ? 24 : isSmallScreen ? 18 : 20,
      fontWeight: 'bold',
      color: 'rgb(11, 26, 81)',
      marginBottom: 4,
    },
    statLabel: {
      fontSize: isTablet ? 12 : isSmallScreen ? 10 : 11,
      color: '#6b7280',
    },
    filterContainer: {
      paddingHorizontal: Math.max(16, width * 0.05),
      marginBottom: 20,
    },
    filterRow: {
      flexDirection: 'row',
      marginBottom: 10,
    },
    filterLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: '#333',
      marginRight: 10,
      alignSelf: 'center',
    },
    filterButton: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 15,
      backgroundColor: '#f8f9fa',
      marginRight: 8,
    },
    activeFilter: {
      backgroundColor: 'rgb(11, 26, 81)',
    },
    filterButtonText: {
      fontSize: 12,
      color: '#666',
    },
    activeFilterText: {
      color: '#fff',
    },
    usersList: {
      paddingHorizontal: Math.max(16, width * 0.05),
      paddingBottom: Math.max(32, height * 0.04),
    },
    userCard: {
      backgroundColor: 'white',
      borderRadius: 12,
      padding: Math.max(16, width * 0.04),
      marginBottom: 12,
      // @ts-ignore
      boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
    },
    userHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    userInfo: {
      flex: 1,
    },
    userName: {
      fontSize: isTablet ? 16 : isSmallScreen ? 13 : 14,
      fontWeight: '600',
      color: '#111827',
      marginBottom: 4,
    },
    userEmail: {
      fontSize: isTablet ? 12 : isSmallScreen ? 10 : 11,
      color: '#6b7280',
      marginBottom: 2,
    },
    userPhone: {
      fontSize: isTablet ? 12 : isSmallScreen ? 10 : 11,
      color: '#6b7280',
    },
    userBadges: {
      alignItems: 'flex-end',
      gap: 4,
    },
    roleBadge: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 12,
    },
    statusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 12,
    },
    badgeText: {
      fontSize: 10,
      fontWeight: '600',
      color: 'white',
    },
    userDetails: {
      borderTopWidth: 1,
      borderTopColor: '#f3f4f6',
      paddingTop: 12,
    },
    errorCard: {
      backgroundColor: '#fef2f2',
      borderRadius: 10,
      padding: 16,
      marginBottom: 16,
    },
    errorText: {
      color: '#b91c1c',
      marginBottom: 8,
    },
    retryText: {
      color: 'rgb(11, 26, 81)',
      fontWeight: '600',
    },
    emptyText: {
      color: '#6b7280',
      textAlign: 'center',
      paddingVertical: 24,
    },
    reasonInput: {
      minHeight: 44,
      maxHeight: 100,
      borderWidth: 1,
      borderColor: '#d1d5db',
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: '#111827',
    },
    detailText: {
      fontSize: isTablet ? 12 : isSmallScreen ? 10 : 11,
      color: '#6b7280',
      marginBottom: 4,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    modalContent: {
      backgroundColor: 'white',
      borderRadius: 20,
      width: '90%',
      maxWidth: 500,
      maxHeight: '80%',
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: 20,
      borderBottomWidth: 1,
      borderBottomColor: '#eee',
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: '600',
      color: '#111827',
    },
    modalBody: {
      padding: 20,
    },
    modalUserName: {
      fontSize: 20,
      fontWeight: 'bold',
      color: '#111827',
      marginBottom: 20,
      textAlign: 'center',
    },
    modalSection: {
      marginBottom: 20,
    },
    modalSectionTitle: {
      fontSize: 16,
      fontWeight: '600',
      color: '#111827',
      marginBottom: 8,
    },
    modalText: {
      fontSize: 14,
      color: '#6b7280',
      marginBottom: 4,
    },
    modalActions: {
      gap: 12,
      marginTop: 20,
    },
    actionButton: {
      paddingVertical: 12,
      borderRadius: 8,
      alignItems: 'center',
    },
    actionButtonText: {
      color: 'white',
      fontSize: 14,
      fontWeight: '600',
    },
  });
};
