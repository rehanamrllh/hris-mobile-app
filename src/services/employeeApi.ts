import { supabase } from "@/lib/supabase";
import type { Database } from "@/types/database";
import {
  ExternalEmployee,
  ExternalEmployeeResponse,
} from "@/types/externalEmployee";

export type RegisteredEmployee =
  Database["public"]["Functions"]["get_registered_employees"]["Returns"][number];

const EMPLOYEE_API_URL = "https://dummyjson.com/users";

export async function getRegisteredEmployees(): Promise<RegisteredEmployee[]> {
  const { data, error } = await supabase.rpc("get_registered_employees");

  if (error) {
    throw new Error(`Gagal memuat pegawai terdaftar: ${error.message}`);
  }

  return (data ?? []) as RegisteredEmployee[];
}

export async function getEmployees(
  signal?: AbortSignal,
): Promise<ExternalEmployeeResponse> {
  const response = await fetch(EMPLOYEE_API_URL, { signal });

  if (!response.ok) {
    return Promise.reject(
      new Error(
        `Gagal mengambil data karyawan. Status server: ${response.status}`,
      ),
    );
  }

  return response.json() as Promise<ExternalEmployeeResponse>;
}

export async function getEmployeeById(
  id: number,
): Promise<ExternalEmployee> {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("ID karyawan harus berupa bilangan bulat positif.");
  }

  const response = await fetch(`${EMPLOYEE_API_URL}/${id}`);

  if (!response.ok) {
    throw new Error(
      `Gagal mengambil data karyawan dengan ID ${id}. Status server: ${response.status}`,
    );
  }

  return response.json() as Promise<ExternalEmployee>;
}