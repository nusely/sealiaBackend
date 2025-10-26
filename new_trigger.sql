-- Create a new handle_new_user trigger that handles all fields properly
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    -- Insert basic user data first
    INSERT INTO public.users (
        id, 
        email, 
        name,
        first_name,
        last_name
    )
    VALUES (
        NEW.id, 
        NEW.email, 
        COALESCE(NEW.raw_user_meta_data->>'name', NEW.email),
        COALESCE(NEW.raw_user_meta_data->>'first_name', ''),
        COALESCE(NEW.raw_user_meta_data->>'last_name', '')
    );
    
    -- Update with additional fields if they exist
    UPDATE public.users 
    SET 
        business_name = COALESCE(NEW.raw_user_meta_data->>'business_name', business_name),
        sector_id = CASE 
            WHEN NEW.raw_user_meta_data->>'sector' = 'other' THEN NULL 
            ELSE NEW.raw_user_meta_data->>'sector' 
        END,
        phone = COALESCE(NEW.raw_user_meta_data->>'phone', phone),
        city = COALESCE(NEW.raw_user_meta_data->>'city', city),
        state = COALESCE(NEW.raw_user_meta_data->>'state', state),
        country = COALESCE(NEW.raw_user_meta_data->>'country', country),
        preferred_contact = COALESCE(NEW.raw_user_meta_data->>'preferred_contact', preferred_contact),
        updated_at = NOW()
    WHERE id = NEW.id;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


