import { initializeSupabase } from './utils/supabase.js';
import axios from 'axios';

// Test Paystack Integration
async function testPaystackIntegration() {
  try {
    console.log('🧪 Testing Paystack Integration...');
    
    const supabase = initializeSupabase();
    console.log('✅ Supabase client initialized');

    // Test 1: Initialize a test transaction
    console.log('\n📝 Test 1: Initialize Transaction');
    const testTransaction = {
      email: 'test@example.com',
      amount: 1000, // 10 GHS (1000 pesewas)
      currency: 'GHS',
      plan_id: 'starter',
      user_id: 'test-user-id'
    };

    const initResponse = await axios.post('http://localhost:5000/api/super-admin/paystack/initialize', testTransaction, {
      headers: { 'Content-Type': 'application/json' }
    });

    if (initResponse.data.success) {
      console.log('✅ Transaction initialized successfully');
      console.log('📋 Reference:', initResponse.data.data.reference);
      console.log('🔗 Authorization URL:', initResponse.data.data.authorization_url);
      
      // Test 2: Verify transaction (this would normally be done after payment)
      console.log('\n📝 Test 2: Verify Transaction');
      console.log('⚠️  Note: This test requires a real Paystack reference from a completed payment');
      console.log('💡 To test verification, use a real Paystack test reference');
      
      // Test 3: Check currency rates
      console.log('\n📝 Test 3: Currency Rates');
      const ratesResponse = await axios.get('http://localhost:5000/api/super-admin/currency-rates');
      
      if (ratesResponse.data.success) {
        console.log('✅ Currency rates loaded successfully');
        ratesResponse.data.data.rates.forEach(rate => {
          console.log(`💰 ${rate.currency_name} (${rate.currency_code}): ${rate.symbol}1 = $${rate.rate_to_usd}`);
        });
      }

      // Test 4: Check billing plans
      console.log('\n📝 Test 4: Billing Plans');
      const plansResponse = await axios.get('http://localhost:5000/api/super-admin/billing/plans');
      
      if (plansResponse.data.success) {
        console.log('✅ Billing plans loaded successfully');
        plansResponse.data.data.plans.forEach(plan => {
          console.log(`📦 ${plan.name}: ${plan.currency}${plan.base_price_usd} (${plan.short_id})`);
        });
      }

      // Test 5: Create a test transaction record
      console.log('\n📝 Test 5: Create Test Transaction');
      const { data: transaction, error: transactionError } = await supabase
        .from('transactions')
        .insert({
          user_id: '00000000-0000-0000-0000-000000000000', // Test UUID
          plan_id: null, // Will be set when we have a real plan
          amount: 10.00,
          currency: 'GHS',
          original_amount: 10.00,
          original_currency: 'GHS',
          status: 'pending',
          payment_method: 'paystack',
          paystack_reference: initResponse.data.data.reference,
          country_code: 'GH',
          gateway_response: initResponse.data.data
        })
        .select()
        .single();

      if (transactionError) {
        console.error('❌ Error creating test transaction:', transactionError);
      } else {
        console.log('✅ Test transaction created successfully');
        console.log('🆔 Transaction ID:', transaction.id);
        console.log('💰 Amount:', transaction.currency + transaction.amount);
        console.log('📋 Paystack Reference:', transaction.paystack_reference);
      }

    } else {
      console.error('❌ Failed to initialize transaction:', initResponse.data.error);
    }

  } catch (error) {
    console.error('❌ Paystack test failed:', error.message);
    if (error.response) {
      console.error('📋 Response data:', error.response.data);
    }
  }
}

// Run the test
testPaystackIntegration();
