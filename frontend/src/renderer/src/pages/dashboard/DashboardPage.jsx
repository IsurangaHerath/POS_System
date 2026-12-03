/**
 * Dashboard Page Component
 * 
 * Main dashboard displaying key metrics and widgets including:
 * - Sales statistics (today and monthly)
 * - Product counts and low stock alerts
 * - Top products list
 * - Low stock products list
 * - Recent sales activity
 */

import React, { useState, useEffect } from 'react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';

// Dashboard component imports
import StatCard from '../../components/Dashboard/StatCard';
import SalesChart from '../../components/Dashboard/SalesChart';
import { Banknote, ShoppingBag, TrendingUp, TriangleAlert } from 'lucide-react';
import TopProducts from '../../components/Dashboard/TopProducts';
import LowStockAlert from '../../components/Dashboard/LowStockAlert';
import RecentSales from '../../components/Dashboard/RecentSales';

/**
 * Dashboard Page Component
 * Displays store metrics and real-time data
 */
const DashboardPage = () => {
    // Authentication context
    const { user: currentUser } = useAuth();
    // Currency context
    const { formatPrice } = useCurrency();

    // Loading state
    const [isLoading, setIsLoading] = useState(true);

    // Dashboard data state with default values
    const [dashboardData, setDashboardData] = useState({
        stats: {
            todaySales: 0,
            todayOrders: 0,
            monthlyRevenue: 0,
            monthlyOrders: 0,
            totalProducts: 0,
            lowStockCount: 0
        },
        topProducts: [],
        lowStockProducts: [],
        recentSales: []
    });

    /**
     * Fetches all dashboard data from the API
     * Uses Promise.all for parallel requests with error handling
     */
    const fetchDashboardData = async () => {
        try {
            setIsLoading(true);

            // Fetch all dashboard components in parallel
            const [
                statsResponse,
                topProductsResponse,
                lowStockResponse,
                recentSalesResponse
            ] = await Promise.all([
                // Statistics endpoint
                api.get('/dashboard/summary').catch(() => ({ 
                    data: { data: dashboardData.stats } 
                })),
                // Top products endpoint
                api.get('/dashboard/top-products').catch(() => ({ 
                    data: { data: [] } 
                })),
                // Low stock alert endpoint
                api.get('/dashboard/low-stock').catch(() => ({ 
                    data: { data: [] } 
                })),
                // Recent sales endpoint
                api.get('/dashboard/recent-sales').catch(() => ({ 
                    data: { data: [] } 
                }))
            ]);

            // Map backend response to frontend expected format
            const summaryData = statsResponse.data.data;
            const mappedStats = summaryData ? {
                todaySales: summaryData.today?.total_sales || 0,
                todayOrders: summaryData.today?.transactions || 0,
                monthlyRevenue: summaryData.month?.total_sales || 0,
                monthlyOrders: summaryData.month?.transactions || 0,
                totalProducts: summaryData.inventory?.total_products || 0,
                lowStockCount: summaryData.inventory?.low_stock_count || 0
            } : dashboardData.stats;

            // Update state with fetched data
            setDashboardData({
                stats: mappedStats,
                topProducts: topProductsResponse.data.data || [],
                lowStockProducts: lowStockResponse.data.data || [],
                recentSales: recentSalesResponse.data.data || []
            });
        } catch (error) {
            console.error('Failed to fetch dashboard data:', error);
        } finally {
            setIsLoading(false);
        }
    };

    /**
     * Set up real-time polling for dashboard data
     * Polls every 30 seconds to keep data fresh
     */
    useEffect(() => {
        // Initial fetch
        fetchDashboardData();

        // Set up polling interval (30 seconds)
        const pollInterval = setInterval(() => {
            fetchDashboardData();
        }, 30000);

        // Cleanup on unmount
        return () => clearInterval(pollInterval);
    }, []);

    /**
     * Formats a numeric amount using global currency context
     * @param {number} amount - The amount to format
     * @returns {string} Formatted currency string
     */
    const formatCurrency = (amount) => {
        return formatPrice(amount || 0);
    };

    /**
     * Returns a greeting based on the current hour
     * @returns {string} Time-appropriate greeting
     */
    const getTimeBasedGreeting = () => {
        const currentHour = new Date().getHours();
        if (currentHour < 12) return 'Good morning';
        if (currentHour < 18) return 'Good afternoon';
        return 'Good evening';
    };

    // Show loading spinner while fetching data
    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-96">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                        {getTimeBasedGreeting()}, {currentUser?.full_name || currentUser?.username}!
                    </h1>
                    <p className="text-gray-500 dark:text-gray-400 mt-1">
                        Here's what's happening with your store today.
                    </p>
                </div>
                <div className="text-sm text-gray-500 dark:text-gray-400">
                    {new Date().toLocaleDateString('en-GB', {
                        weekday: 'long',
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric'
                    })}
                </div>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    title="Today's sales"
                    value={formatCurrency(dashboardData.stats.todaySales)}
                    subtitle={`${dashboardData.stats.todayOrders} ${dashboardData.stats.todayOrders === 1 ? 'sale' : 'sales'}`}
                    icon={<Banknote className="w-6 h-6" />}
                    color="primary"
                />
                <StatCard
                    title="Average sale today"
                    value={formatCurrency(dashboardData.stats.todayOrders > 0 ? dashboardData.stats.todaySales / dashboardData.stats.todayOrders : 0)}
                    subtitle="Per completed sale"
                    icon={<ShoppingBag className="w-6 h-6" />}
                    color="accent"
                />
                <StatCard
                    title="This month"
                    value={formatCurrency(dashboardData.stats.monthlyRevenue)}
                    subtitle={`${dashboardData.stats.monthlyOrders} ${dashboardData.stats.monthlyOrders === 1 ? 'sale' : 'sales'}`}
                    icon={<TrendingUp className="w-6 h-6" />}
                    color="neutral"
                />
                <StatCard
                    title="Low stock"
                    value={dashboardData.stats.lowStockCount}
                    subtitle={`of ${dashboardData.stats.totalProducts} active products`}
                    icon={<TriangleAlert className="w-6 h-6" />}
                    color={dashboardData.stats.lowStockCount > 0 ? 'critical' : 'neutral'}
                    alert={dashboardData.stats.lowStockCount > 0}
                />
            </div>

            {/* Sales over time */}
            <SalesChart />

            {/* Top Products and Low Stock Alert Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <LowStockAlert products={dashboardData.lowStockProducts} />
                <TopProducts 
                    products={dashboardData.topProducts} 
                    formatCurrency={formatCurrency} 
                />
            </div>

            {/* Recent Sales Row */}
            <div className="grid grid-cols-1 gap-6">
                <RecentSales 
                    sales={dashboardData.recentSales} 
                    formatCurrency={formatCurrency} 
                />
            </div>
        </div>
    );
};

export default DashboardPage;
