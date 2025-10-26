// Test script for WhatsApp webhook
import axios from 'axios'

const WEBHOOK_URL = 'http://localhost:5002/api/whatsapp/webhook'

// Test webhook verification
async function testWebhookVerification() {
  try {
    console.log('Testing webhook verification...')
    const response = await axios.get(WEBHOOK_URL, {
      params: {
        'hub.mode': 'subscribe',
        'hub.verify_token': 'your-webhook-verify-token',
        'hub.challenge': 'test-challenge-123'
      }
    })
    console.log('Webhook verification response:', response.data)
  } catch (error) {
    console.error('Webhook verification failed:', error.message)
  }
}

// Test webhook message processing
async function testWebhookMessage() {
  try {
    console.log('Testing webhook message processing...')
    const testMessage = {
      object: 'whatsapp_business_account',
      entry: [{
        changes: [{
          value: {
            messages: [{
              from: '233557890123',
              text: {
                body: '/@create contract Website-Design'
              }
            }]
          }
        }]
      }]
    }
    
    const response = await axios.post(WEBHOOK_URL, testMessage, {
      headers: {
        'Content-Type': 'application/json'
      }
    })
    console.log('Webhook message response:', response.data)
  } catch (error) {
    console.error('Webhook message test failed:', error.message)
  }
}

// Run tests
async function runTests() {
  console.log('🧪 Testing WhatsApp Webhook...\n')
  
  await testWebhookVerification()
  console.log('\n' + '='.repeat(50) + '\n')
  await testWebhookMessage()
  
  console.log('\n✅ Webhook tests completed!')
}

runTests().catch(console.error)

