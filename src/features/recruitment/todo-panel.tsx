"use client";

import { ArrowLeft, Check, ChevronRight } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { ago } from "@/shared/lib/format";
import { useApp } from "@/shared/store/app-store";
import { todoCategories, type Category } from "./todo-categories";
import { TodoRing } from "./todo-ring";

const PARAM = "todo";
const SLIDE = { duration: 0.28, ease: [0.22, 1, 0.36, 1] } as const;

/** The open category is part of the address, so Back closes it and coming back from a task opens it again. */
function show(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set(PARAM, id);
  else url.searchParams.delete(PARAM);
  window.history.pushState(null, "", url);
}

/** How long the oldest work in a category has been waiting. */
function oldest({ tasks }: Category) {
  const since = tasks.flatMap((task) => task.waitingSince ?? []).sort()[0];
  return since ? `Oldest: ${ago(since)}` : null;
}

/** This person's work: a chart of the categories, and the tasks of one category after a click on it. */
export function TodoPanel() {
  const { data, me } = useApp();
  const categories = todoCategories(data, me);
  const wanted = useSearchParams().get(PARAM);
  // the last task of a category may just have been done
  const open = categories.find((c) => c.id === wanted);
  const [hovered, setHovered] = useState<string | null>(null);
  const pointed = open ? undefined : categories.find((c) => c.id === hovered);
  const shown = open ?? pointed;
  const total = categories.reduce((sum, c) => sum + c.count, 0);

  const pick = (id: string | null) => {
    setHovered(null);
    show(id);
  };

  return (
    <section aria-labelledby="ats-todo" className="pv-todo">
      <header>
        <h2 id="ats-todo">To-do</h2>
        {open ? (
          <button type="button" className="pv-link flex items-center gap-1.5" onClick={() => pick(null)}>
            <ArrowLeft aria-hidden className="size-4" />
            All Categories
          </button>
        ) : null}
      </header>
      {!total ? (
        <div className="done">
          <span>
            <Check aria-hidden className="size-7" />
          </span>
          <b>All done</b>
          <p>Nothing to do right now.</p>
        </div>
      ) : (
        <>
          <div className="top" data-open={open ? "" : undefined}>
            <TodoRing categories={categories} open={open?.id} hovered={pointed?.id} onHover={setHovered} onPick={pick}>
              <b>{shown?.count ?? total}</b>
              {open ? null : <small>{pointed?.label ?? "to do"}</small>}
            </TodoRing>
            {open ? (
              <motion.div key={open.id} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={SLIDE}>
                <h3>{open.label}</h3>
                <p>{oldest(open)}</p>
              </motion.div>
            ) : null}
          </div>
          <motion.ul
            key={open?.id ?? "all"}
            className="pv-rows"
            aria-label={open ? `Tasks: ${open.label}` : "Categories"}
            initial={{ opacity: 0.4, x: open ? 28 : -28 }}
            animate={{ opacity: 1, x: 0 }}
            transition={SLIDE}
          >
            {open
              ? open.tasks.map((task) => (
                  <li key={task.key}>
                    <Link href={task.href}>
                      <span>
                        <b>{task.title}</b>
                        <small>{task.job}</small>
                      </span>
                      {task.time ? <em>{task.time}</em> : null}
                      <ChevronRight aria-hidden className="size-4 opacity-40" />
                    </Link>
                  </li>
                ))
              : categories.map((category) => (
                  <li key={category.id}>
                    <button
                      type="button"
                      data-pointed={category.id === hovered ? "" : undefined}
                      onClick={() => pick(category.id)}
                      onPointerEnter={() => setHovered(category.id)}
                      onPointerLeave={() => setHovered(null)}
                    >
                      <s aria-hidden style={{ background: category.color }} />
                      <span>
                        <b>{category.label}</b>
                        <small>{oldest(category)}</small>
                      </span>
                      <strong>{category.count}</strong>
                      <ChevronRight aria-hidden className="size-4 opacity-40" />
                    </button>
                  </li>
                ))}
          </motion.ul>
        </>
      )}
    </section>
  );
}
