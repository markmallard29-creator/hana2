"use client";
import { OrganizationSwitcher, UserButton } from "@clerk/nextjs";

/** Team switcher and account menu (Clerk), shown in the header when accounts are on. */
export function AccountMenu() {
  return (
    <div className="ml-3 flex items-center gap-3">
      <OrganizationSwitcher
        hidePersonal
        afterSelectOrganizationUrl="/"
        afterCreateOrganizationUrl="/team"
        appearance={{ elements: { organizationSwitcherTrigger: "rounded-md px-2 py-1.5 text-[15px]" } }}
      />
      <UserButton />
    </div>
  );
}
