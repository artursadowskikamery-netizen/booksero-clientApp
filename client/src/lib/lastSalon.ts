// Ostatnio otwarty salon — dzięki temu dolne menu działa też na ekranach
// bez salonu w adresie (np. wybór salonu sieci pod zakładką "Salon").
import { czytaj, zapisz } from "./pamiec";

const KEY = "booksero_last_salon";

export const saveLastSalon = (salonId: string) => zapisz(KEY, salonId);
export const loadLastSalon = (): string | null => czytaj(KEY);
