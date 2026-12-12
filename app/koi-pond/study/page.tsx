import type { Metadata } from "next";
import ShoreStudy from "@/src/components/pond/ShoreStudy";

export const metadata:Metadata={title:"岸与水之间 · 局部样片",robots:{index:false,follow:false}};
export default function Page(){return <ShoreStudy/>;}
