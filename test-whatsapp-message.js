import axios from 'axios'

// Test WhatsApp webhook with a sample message
async function testWhatsAppMessage() {
  try {
    // Update this URL to your ngrok URL or network IP
    const webhookUrl = 'https://sondra-overglad-hypersensually.ngrok-free.dev/api/whatsapp/webhook'
    // For network testing, you can also use: http://[YOUR_IP]:5000/api/whatsapp/webhook
    
    const testMessage = {
      object: 'whatsapp_business_account',
      entry: [{
        id: 'ENTRY_ID',
        changes: [{
          value: {
            messaging_product: 'whatsapp',
            metadata: {
              display_phone_number: '15551234567',
              phone_number_id: '855941914263760'
            },
            messages: [{
              from: '15551234567',
              id: 'wamid.test123',
              timestamp: '1640995200',
              text: {
                body: '/@create contract Photography'
              },
              type: 'text'
            }]
          },
          field: 'messages'
        }]
      }]
    }

    console.log('Sending test message to webhook...')
    const response = await axios.post(webhookUrl, testMessage)
    console.log('Response:', response.status, response.data)
    
  } catch (error) {
    console.error('Error testing webhook:', error.message)
  }
}

testWhatsAppMessage()
