import axios from 'axios';

class PaystackService {
  constructor() {
    this.secretKey = process.env.PAYSTACK_SECRET_KEY;
    this.publicKey = process.env.PAYSTACK_PUBLIC_KEY;
    this.baseURL = 'https://api.paystack.co';
    
    this.client = axios.create({
      baseURL: this.baseURL,
      headers: {
        'Authorization': `Bearer ${this.secretKey}`,
        'Content-Type': 'application/json'
      }
    });
  }

  // Initialize transaction
  async initializeTransaction(transactionData) {
    try {
      const {
        email,
        amount,
        currency = 'GHS', // Default to Ghana Cedis
        plan_id,
        user_id,
        metadata = {}
      } = transactionData;

      const response = await this.client.post('/transaction/initialize', {
        email,
        amount: Math.round(amount * 100), // Convert to kobo/pesewas
        currency,
        metadata: {
          plan_id,
          user_id,
          ...metadata
        }
      });

      return {
        success: true,
        data: response.data.data
      };
    } catch (error) {
      console.error('Paystack initialization error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data?.message || 'Failed to initialize transaction'
      };
    }
  }

  // Verify transaction
  async verifyTransaction(reference) {
    try {
      const response = await this.client.get(`/transaction/verify/${reference}`);
      
      return {
        success: true,
        data: response.data.data
      };
    } catch (error) {
      console.error('Paystack verification error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data?.message || 'Failed to verify transaction'
      };
    }
  }

  // Get transaction details
  async getTransaction(reference) {
    try {
      const response = await this.client.get(`/transaction/${reference}`);
      
      return {
        success: true,
        data: response.data.data
      };
    } catch (error) {
      console.error('Paystack get transaction error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data?.message || 'Failed to get transaction'
      };
    }
  }

  // List transactions
  async listTransactions(params = {}) {
    try {
      const response = await this.client.get('/transaction', { params });
      
      return {
        success: true,
        data: response.data.data
      };
    } catch (error) {
      console.error('Paystack list transactions error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data?.message || 'Failed to list transactions'
      };
    }
  }

  // Create customer
  async createCustomer(customerData) {
    try {
      const { email, first_name, last_name, phone, metadata = {} } = customerData;
      
      const response = await this.client.post('/customer', {
        email,
        first_name,
        last_name,
        phone,
        metadata
      });

      return {
        success: true,
        data: response.data.data
      };
    } catch (error) {
      console.error('Paystack create customer error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data?.message || 'Failed to create customer'
      };
    }
  }

  // Get customer
  async getCustomer(customerCode) {
    try {
      const response = await this.client.get(`/customer/${customerCode}`);
      
      return {
        success: true,
        data: response.data.data
      };
    } catch (error) {
      console.error('Paystack get customer error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data?.message || 'Failed to get customer'
      };
    }
  }

  // List all plans
  async listPlans(params = {}) {
    try {
      const response = await this.client.get('/plan', { params });
      
      return {
        success: true,
        data: response.data.data
      };
    } catch (error) {
      console.error('Paystack list plans error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data?.message || 'Failed to list plans'
      };
    }
  }

  // Get a specific plan
  async getPlan(planId) {
    try {
      const response = await this.client.get(`/plan/${planId}`);
      
      return {
        success: true,
        data: response.data.data
      };
    } catch (error) {
      console.error('Paystack get plan error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data?.message || 'Failed to get plan'
      };
    }
  }

  // Create subscription plan
  async createPlan(planData) {
    try {
      const {
        name,
        amount,
        interval = 'monthly',
        currency = 'GHS',
        description,
        send_invoices = true,
        send_sms = false,
        currency_code = 'GHS'
      } = planData;

      const response = await this.client.post('/plan', {
        name,
        amount: Math.round(amount * 100), // Convert to kobo/pesewas
        interval,
        currency,
        description,
        send_invoices,
        send_sms
      });

      return {
        success: true,
        data: response.data.data
      };
    } catch (error) {
      console.error('Paystack create plan error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data?.message || 'Failed to create plan'
      };
    }
  }

  // Create subscription
  async createSubscription(subscriptionData) {
    try {
      const {
        customer,
        plan,
        authorization,
        start_date
      } = subscriptionData;

      const response = await this.client.post('/subscription', {
        customer,
        plan,
        authorization,
        start_date
      });

      return {
        success: true,
        data: response.data.data
      };
    } catch (error) {
      console.error('Paystack create subscription error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data?.message || 'Failed to create subscription'
      };
    }
  }

  // Get subscription
  async getSubscription(subscriptionId) {
    try {
      const response = await this.client.get(`/subscription/${subscriptionId}`);
      
      return {
        success: true,
        data: response.data.data
      };
    } catch (error) {
      console.error('Paystack get subscription error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data?.message || 'Failed to get subscription'
      };
    }
  }

  // Enable subscription
  async enableSubscription(subscriptionId) {
    try {
      const response = await this.client.post(`/subscription/enable`, {
        code: subscriptionId,
        token: 'dummy_token' // This might need to be a real token
      });

      return {
        success: true,
        data: response.data.data
      };
    } catch (error) {
      console.error('Paystack enable subscription error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data?.message || 'Failed to enable subscription'
      };
    }
  }

  // Disable subscription
  async disableSubscription(subscriptionId) {
    try {
      const response = await this.client.post(`/subscription/disable`, {
        code: subscriptionId,
        token: 'dummy_token' // This might need to be a real token
      });

      return {
        success: true,
        data: response.data.data
      };
    } catch (error) {
      console.error('Paystack disable subscription error:', error.response?.data || error.message);
      return {
        success: false,
        error: error.response?.data?.message || 'Failed to disable subscription'
      };
    }
  }

  // Convert currency (using a simple rate conversion)
  convertCurrency(amount, fromCurrency, toCurrency) {
    // This is a simplified conversion - in production, use a real currency API
    const rates = {
      'USD': 1,
      'GHS': 0.0001,
      'NGN': 0.0007,
      'KES': 0.0067,
      'ZAR': 0.053,
      'EGP': 0.032
    };

    const fromRate = rates[fromCurrency] || 1;
    const toRate = rates[toCurrency] || 1;
    
    return (amount * fromRate) / toRate;
  }
}

export default new PaystackService();
