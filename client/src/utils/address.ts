import { toEnglishDigits } from "./auction";
import type { ShippingAddress } from "../types";

export type AddressErrors = Partial<Record<keyof ShippingAddress, string>>;

export const validateAddress = (v: ShippingAddress): AddressErrors => {
  const errors: AddressErrors = {};
  const name = v.recipientName.trim();
  const phone = toEnglishDigits(v.phone);
  const postal = toEnglishDigits(v.postalCode);
  const address = v.address.trim();

  if (name.length < 3 || name.length > 80)
    errors.recipientName = "نام گیرنده باید بین ۳ تا ۸۰ حرف باشد.";
  if (!/^09\d{9}$/.test(phone))
    errors.phone = "شماره‌ی موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.";
  if (!/^\d{10}$/.test(postal)) errors.postalCode = "کد پستی باید ۱۰ رقم باشد.";
  if (address.length < 10 || address.length > 300)
    errors.address = "نشانی باید بین ۱۰ تا ۳۰۰ حرف باشد.";
  return errors;
};

export const normalizeAddress = (v: ShippingAddress): ShippingAddress => ({
  recipientName: v.recipientName.trim(),
  phone: toEnglishDigits(v.phone),
  postalCode: toEnglishDigits(v.postalCode),
  address: v.address.trim(),
});
