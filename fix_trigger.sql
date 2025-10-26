-- Fix the handle_new_user trigger function to handle new fields properly
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.users (
        id, 
        email, 
        name,
        first_name,
        last_name,
        business_name,
        sector_id,
        phone,
        city,
        state,
        country,
        preferred_contact
    )
    VALUES (
        NEW.id, 
        NEW.email, 
        COALESCE(NEW.raw_user_meta_data->>'name', NEW.email),
        NEW.raw_user_meta_data->>'first_name',
        NEW.raw_user_meta_data->>'last_name',
        NEW.raw_user_meta_data->>'business_name',
        CASE 
            WHEN NEW.raw_user_meta_data->>'sector' = 'other' THEN NULL 
            ELSE NEW.raw_user_meta_data->>'sector' 
        END,
        NEW.raw_user_meta_data->>'phone',
        NEW.raw_user_meta_data->>'city',
        NEW.raw_user_meta_data->>'state',
        NEW.raw_user_meta_data->>'country',
        NEW.raw_user_meta_data->>'preferred_contact'
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;


