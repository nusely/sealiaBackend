# WhatsApp Cloud API Setup Guide

## 🚀 Step-by-Step Implementation

### 1. Meta for Developers Setup

1. **Go to [Meta for Developers](https://developers.facebook.com/)**
2. **Create a new app** or use existing one
3. **Add WhatsApp product** to your app
4. **Get your credentials:**
   - Phone Number ID
   - WhatsApp Business Account ID  
   - Permanent Access Token

### 2. Environment Variables

Update your `.env` file with the following:

```env
# WhatsApp Cloud API
WHATSAPP_ACCESS_TOKEN=your-permanent-access-token
WHATSAPP_PHONE_NUMBER_ID=your-phone-number-id
WHATSAPP_WEBHOOK_VERIFY_TOKEN=your-custom-verify-token

# OpenAI (for AI refinement)
OPENAI_API_KEY=your-openai-api-key

# Cloudflare R2 (for PDF storage)
R2_ACCOUNT_ID=your-r2-account-id
R2_ACCESS_KEY_ID=your-r2-access-key
R2_SECRET_ACCESS_KEY=your-r2-secret-key
R2_BUCKET_NAME=sealia-contracts
R2_PUBLIC_URL=https://your-r2-domain.com
```

### 3. Webhook Configuration

1. **Set webhook URL:** `https://your-domain.com/api/whatsapp/webhook`
2. **Set verify token:** Use the same token as `WHATSAPP_WEBHOOK_VERIFY_TOKEN`
3. **Subscribe to events:**
   - `messages`
   - `message_status`
   - `template_category`

### 4. Testing the Webhook

```bash
# Start the backend server
npm run dev

# Test webhook verification
node test-webhook.js
```

### 5. WhatsApp Commands

Users can interact with your bot using these commands:

#### Create Contract from Template
```
/@create contract Website-Design
/@create contract Photography
/@create contract Consulting
/@create contract Freelance-Project
```

#### Create Blank Contract (from scratch)
```
/@blank contract Photography Services Agreement
/@blank contract Web Development Contract
/@blank contract Consulting Services Agreement
```

#### Contract Flow (Template-based)
1. User sends: `/@create contract [TemplateName]`
2. Bot responds with template details
3. User describes scope of work
4. AI refines the scope
5. Bot asks for client's phone number
6. Contract sent to client for verification

#### Contract Flow (Blank Contract)
1. User sends: `/@blank contract [Contract Title]`
2. Bot asks for complete contract details
3. User provides all contract information
4. AI creates professional contract
5. Bot asks for client's phone number
6. Contract sent to client for verification

### 6. Database Schema

Make sure your Supabase database has these tables:

#### `agreement_templates`
```sql
CREATE TABLE agreement_templates (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  base_price DECIMAL(10,2),
  content TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);
```

#### `agreements` (enhanced)
```sql
ALTER TABLE agreements ADD COLUMN IF NOT EXISTS owner_phone VARCHAR(20);
ALTER TABLE agreements ADD COLUMN IF NOT EXISTS client_phone VARCHAR(20);
ALTER TABLE agreements ADD COLUMN IF NOT EXISTS template_name VARCHAR(255);
ALTER TABLE agreements ADD COLUMN IF NOT EXISTS scope_description TEXT;
ALTER TABLE agreements ADD COLUMN IF NOT EXISTS refined_scope TEXT;
ALTER TABLE agreements ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'pending';
```

### 7. Sample Templates

Insert some sample templates:

```sql
INSERT INTO agreement_templates (name, description, base_price, content) VALUES
('Website-Design', 'Professional website design and development services', 2500.00, 'Website Design Contract Template...'),
('Photography', 'Professional photography services contract', 800.00, 'Photography Services Contract Template...'),
('Consulting', 'Business consulting services agreement', 150.00, 'Consulting Services Agreement Template...'),
('Freelance-Project', 'General freelance project contract', 500.00, 'Freelance Project Contract Template...');
```

### 8. Webhook Security

- Always verify the webhook signature
- Use HTTPS for webhook URLs
- Implement rate limiting
- Log all webhook events

### 9. Error Handling

The webhook includes comprehensive error handling:
- Invalid commands
- Missing templates
- Database errors
- API failures
- AI service errors

### 10. Monitoring

Monitor your webhook with:
- Console logs for debugging
- Database queries for tracking
- WhatsApp Business API metrics
- Error rate monitoring

## 🔧 Troubleshooting

### Common Issues

1. **Webhook not receiving messages:**
   - Check webhook URL is accessible
   - Verify webhook token matches
   - Ensure HTTPS is enabled

2. **Messages not sending:**
   - Verify access token is valid
   - Check phone number ID
   - Ensure rate limits aren't exceeded

3. **Database errors:**
   - Check Supabase connection
   - Verify table schemas
   - Check RLS policies

### Testing Commands

```bash
# Test webhook locally
curl -X POST http://localhost:5002/api/whatsapp/webhook \
  -H "Content-Type: application/json" \
  -d '{"object":"whatsapp_business_account","entry":[{"changes":[{"value":{"messages":[{"from":"233557890123","text":{"body":"/@create contract Website-Design"}}]}}]}]}'
```

## 📱 Next Steps

1. Set up your Meta for Developers account
2. Configure webhook URL
3. Test with sample messages
4. Deploy to production
5. Monitor and optimize

Your WhatsApp contract bot is now ready! 🎉
